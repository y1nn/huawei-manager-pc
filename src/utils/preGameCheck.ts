/**
 * Pre-Game Quick Check Engine (Huawei Manager Pro v2.1)
 * - Evaluates WAN IP subnet match, preferred cell tower, RF signal (SINR/RSRP),
 *   and 3 real TCP SYN-ACK probes to AWS Frankfurt (dynamodb.eu-central-1.amazonaws.com:443).
 * - Exposes a pure `evaluatePreGameResult()` for deterministic unit testing.
 */

import type { SignalInfo } from '../api/types';
import { connectionStore, telemetryStore } from '../core/state/appStore';
import { decodeTowerCell } from './bandInfo';
import {
  ipHunterService,
  isValidIpv4,
  matchIpSubnet,
  type PreferredTower,
} from './ipHunterService';
import { calculateJitter, pingTarget } from './pingDiagnostics';

export type PreGameItemStatus = 'pass' | 'warn' | 'fail' | 'skipped';

export type PreGameVerdict = 'ready' | 'warning' | 'not_ready';

export interface PreGameCheckItem {
  status: PreGameItemStatus;
  title: string;
  value: string;
  detail: string;
}

export interface PreGameCheckConfig {
  maxFrankfurtPingMs: number;
  minSinrDb: number;
  minRsrpDbm: number;
}

export interface PreGameCheckResult {
  timestamp: number;
  verdict: PreGameVerdict;
  summary: string;
  checks: {
    ip: PreGameCheckItem;
    tower: PreGameCheckItem;
    rf: PreGameCheckItem;
    euPing: PreGameCheckItem;
  };
  frankfurtAvgMs: number | null;
  frankfurtJitterMs: number | null;
  isDemo: boolean;
}

export interface PreGameEvaluationInput {
  wanIp: string | null;
  targetSubnet: string | null;
  signal: SignalInfo | null;
  preferredTower: PreferredTower | null;
  frankfurtSamples: Array<number | null>;
  config?: Partial<PreGameCheckConfig>;
  isDemo?: boolean;
  timestamp?: number;
}

const STORAGE_KEY = 'hmanager_pregame_config_v1';
const FRANKFURT_TARGET = {
  id: 'eu_frankfurt_aws',
  host: 'dynamodb.eu-central-1.amazonaws.com',
  port: 443,
} as const;
const PROBE_COUNT = 3;
const PROBE_SPACING_MS = 150;

export const DEFAULT_PREGAME_CONFIG: PreGameCheckConfig = {
  maxFrankfurtPingMs: 105,
  minSinrDb: 10,
  minRsrpDbm: -100,
};

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function normalizeConfig(
  partial?: Partial<PreGameCheckConfig>,
  base: PreGameCheckConfig = DEFAULT_PREGAME_CONFIG
): PreGameCheckConfig {
  return {
    maxFrankfurtPingMs: clampNumber(
      partial?.maxFrankfurtPingMs,
      20,
      500,
      base.maxFrankfurtPingMs
    ),
    minSinrDb: clampNumber(partial?.minSinrDb, -20, 30, base.minSinrDb),
    minRsrpDbm: clampNumber(partial?.minRsrpDbm, -140, -44, base.minRsrpDbm),
  };
}

export function getPreGameConfig(): PreGameCheckConfig {
  if (typeof localStorage === 'undefined') {
    return { ...DEFAULT_PREGAME_CONFIG };
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREGAME_CONFIG };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_PREGAME_CONFIG };
    }
    return normalizeConfig(parsed as Partial<PreGameCheckConfig>, DEFAULT_PREGAME_CONFIG);
  } catch {
    return { ...DEFAULT_PREGAME_CONFIG };
  }
}

export function savePreGameConfig(partial: Partial<PreGameCheckConfig>): PreGameCheckConfig {
  const current = getPreGameConfig();
  const next = normalizeConfig(partial, current);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or privacy-mode errors
    }
  }
  return next;
}

function evaluateIpCheck(wanIp: string | null, targetSubnet: string | null): PreGameCheckItem {
  const title = 'نطاق عنوان WAN IP';
  const cleanTarget = (targetSubnet ?? '').trim();
  const cleanIp = (wanIp ?? '').trim();
  const hasValidIp = Boolean(cleanIp && isValidIpv4(cleanIp));

  if (!cleanTarget) {
    return {
      status: 'skipped',
      title,
      value: hasValidIp ? cleanIp : 'غير محدد',
      detail: 'لم يتم تعيين نطاق IP مفضل — يمكنك ضبطه من صفحة الأتمتة لصيد أفضل مسار.',
    };
  }

  if (!hasValidIp) {
    return {
      status: 'fail',
      title,
      value: 'غير متوفر',
      detail: `تعذر قراءة عنوان WAN IP الحالي للتحقق من مطابقته للنطاق ${cleanTarget}.`,
    };
  }

  if (matchIpSubnet(cleanIp, cleanTarget)) {
    return {
      status: 'pass',
      title,
      value: cleanIp,
      detail: `العنوان الحالي يطابق النطاق المفضل (${cleanTarget}).`,
    };
  }

  return {
    status: 'fail',
    title,
    value: cleanIp,
    detail: `العنوان الحالي خارج النطاق المفضل (${cleanTarget}) — يُنصح بتجديد الـ IP.`,
  };
}

function evaluateTowerCheck(
  signal: SignalInfo | null,
  preferredTower: PreferredTower | null
): PreGameCheckItem {
  const title = 'برج الاتصال المرجعي';

  const decoded =
    signal && signal.cellId
      ? decodeTowerCell(signal.cellId, signal.pci, signal.tac, signal.plmn)
      : null;

  const currentEnodeb =
    decoded && decoded.enodebId > 0
      ? String(decoded.enodebId)
      : (signal?.enodebId ?? '').trim();
  const currentPci =
    decoded && decoded.pci !== null
      ? String(decoded.pci)
      : (signal?.pci ?? '').trim();

  const currentValue =
    currentEnodeb || currentPci
      ? `eNodeB ${currentEnodeb || '—'} · PCI ${currentPci || '—'}`
      : 'غير متوفر';

  if (!preferredTower) {
    return {
      status: 'skipped',
      title,
      value: currentValue,
      detail: 'لم يتم حفظ برج مرجعي بعد — احفظ برجك الأفضل لمراقبة التنقل بين الأبراج.',
    };
  }

  if (!signal || (!currentEnodeb && !currentPci)) {
    return {
      status: 'fail',
      title,
      value: 'غير متوفر',
      detail: 'لا تتوفر بيانات البرج الحالي للتحقق من مطابقته للبرج المرجعي.',
    };
  }

  const prefEnodeb = (preferredTower.enodebId ?? '').trim();
  const prefPci = (preferredTower.pci ?? '').trim();

  if (prefEnodeb && currentEnodeb && prefEnodeb !== currentEnodeb) {
    return {
      status: 'fail',
      title,
      value: currentValue,
      detail: `انتقل الراوتر إلى برج مختلف (المرجعي: eNodeB ${prefEnodeb} · PCI ${prefPci || '—'}).`,
    };
  }

  if (prefPci !== '' && currentPci !== '' && prefPci !== currentPci) {
    return {
      status: 'warn',
      title,
      value: currentValue,
      detail: `نفس البرج (eNodeB ${currentEnodeb || prefEnodeb}) لكن تغيّر PCI من ${prefPci} إلى ${currentPci}.`,
    };
  }

  return {
    status: 'pass',
    title,
    value: currentValue,
    detail: `متصل بالبرج المرجعي المطلوب (eNodeB ${prefEnodeb || currentEnodeb || '—'} · PCI ${prefPci || currentPci || '—'}).`,
  };
}

function evaluateRfCheck(signal: SignalInfo | null, config: PreGameCheckConfig): PreGameCheckItem {
  const title = 'جودة إشارة الراديو (RF)';

  const hasValidSinr = signal !== null && typeof signal.sinr === 'number' && Number.isFinite(signal.sinr);
  const hasValidRsrp =
    signal !== null &&
    typeof signal.rsrp === 'number' &&
    Number.isFinite(signal.rsrp) &&
    signal.rsrp < 0;

  if (!hasValidSinr || !hasValidRsrp || !signal) {
    return {
      status: 'fail',
      title,
      value: 'غير متوفر',
      detail: 'تعذر قراءة قيم SINR و RSRP من الراوتر حالياً.',
    };
  }

  const sinr = signal.sinr;
  const rsrp = signal.rsrp;
  const value = `SINR ${sinr} dB · RSRP ${rsrp} dBm`;

  if (sinr >= config.minSinrDb && rsrp >= config.minRsrpDbm) {
    return {
      status: 'pass',
      title,
      value,
      detail: `إشارة قوية ونقية تحقق المعايير المستهدفة (SINR ≥ ${config.minSinrDb} dB و RSRP ≥ ${config.minRsrpDbm} dBm).`,
    };
  }

  if (sinr >= 5 && rsrp >= -110) {
    return {
      status: 'warn',
      title,
      value,
      detail: 'إشارة متوسطة قريبة من الحد الأدنى — قد يحدث تذبذب بسيط أثناء اللعب.',
    };
  }

  return {
    status: 'fail',
    title,
    value,
    detail: 'الإشارة ضعيفة أو التشويش مرتفع (SINR < 5 dB أو RSRP < -110 dBm).',
  };
}

function evaluateEuPingCheck(
  samples: Array<number | null>,
  config: PreGameCheckConfig
): { item: PreGameCheckItem; avgMs: number | null; jitterMs: number | null } {
  const title = 'بنج أوروبا — فرانكفورت (AWS)';
  const valid = samples.filter(
    (ms): ms is number => ms !== null && typeof ms === 'number' && Number.isFinite(ms) && ms >= 0
  );

  if (valid.length === 0) {
    return {
      avgMs: null,
      jitterMs: null,
      item: {
        status: 'fail',
        title,
        value: 'مهلة / غير متاح',
        detail: 'فشلت جميع محاولات الاتصال بمركز بيانات AWS فرانكفورت (443).',
      },
    };
  }

  const avgMs = Math.round((valid.reduce((acc, v) => acc + v, 0) / valid.length) * 10) / 10;
  const jitterMs = calculateJitter(valid);
  const value = `${avgMs} ms · Jitter ${jitterMs} ms`;

  if (avgMs <= config.maxFrankfurtPingMs) {
    return {
      avgMs,
      jitterMs,
      item: {
        status: 'pass',
        title,
        value,
        detail: `استجابة ممتازة نحو فرانكفورت ضمن الحد المستهدف (≤ ${config.maxFrankfurtPingMs} ms).`,
      },
    };
  }

  if (avgMs <= config.maxFrankfurtPingMs + 25) {
    return {
      avgMs,
      jitterMs,
      item: {
        status: 'warn',
        title,
        value,
        detail: `الاستجابة أعلى قليلاً من الحد المستهدف (${config.maxFrankfurtPingMs} ms).`,
      },
    };
  }

  return {
    avgMs,
    jitterMs,
    item: {
      status: 'fail',
      title,
      value,
      detail: `بنج مرتفع نحو فرانكفورت يتجاوز ${config.maxFrankfurtPingMs + 25} ms.`,
    },
  };
}

/**
 * Pure deterministic evaluator for Pre-Game Quick Check results.
 */
export function evaluatePreGameResult(input: PreGameEvaluationInput): PreGameCheckResult {
  const config = normalizeConfig(input.config, DEFAULT_PREGAME_CONFIG);
  const ip = evaluateIpCheck(input.wanIp, input.targetSubnet);
  const tower = evaluateTowerCheck(input.signal, input.preferredTower);
  const rf = evaluateRfCheck(input.signal, config);
  const eu = evaluateEuPingCheck(input.frankfurtSamples, config);

  const statuses: PreGameItemStatus[] = [ip.status, tower.status, rf.status, eu.item.status];

  let verdict: PreGameVerdict = 'ready';
  let summary = 'الاتصال جاهز تماماً للعب التنافسي — الإشارة والمسار في حالة مثالية.';

  if (statuses.includes('fail')) {
    verdict = 'not_ready';
    summary = 'الاتصال غير جاهز للعب حالياً — راجع العناصر التي فشلت أدناه.';
  } else if (statuses.includes('warn')) {
    verdict = 'warning';
    summary = 'الاتصال مقبول مع بعض التنبيهات — يُفضل مراجعة الملاحظات قبل بدء اللعب.';
  }

  return {
    timestamp: input.timestamp ?? Date.now(),
    verdict,
    summary,
    checks: {
      ip,
      tower,
      rf,
      euPing: eu.item,
    },
    frankfurtAvgMs: eu.avgMs,
    frankfurtJitterMs: eu.jitterMs,
    isDemo: Boolean(input.isDemo),
  };
}

function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Runs a full live Pre-Game Quick Check using current stores + 3 real TCP SYN-ACK probes
 * against AWS Frankfurt (`dynamodb.eu-central-1.amazonaws.com:443`) spaced by 150ms.
 */
export async function runPreGameCheck(
  configOverride?: Partial<PreGameCheckConfig>,
  signal?: AbortSignal
): Promise<PreGameCheckResult> {
  const mergedConfig = normalizeConfig(configOverride, getPreGameConfig());
  const conn = connectionStore.getSnapshot();
  const telemetry = telemetryStore.getSnapshot();
  const hunter = ipHunterService.getSnapshot();

  const frankfurtSamples: Array<number | null> = [];

  for (let i = 0; i < PROBE_COUNT; i++) {
    if (signal?.aborted) break;
    const probe = await pingTarget(FRANKFURT_TARGET, signal);
    if (signal?.aborted) break;
    frankfurtSamples.push(probe.ok ? probe.latencyMs : null);
    if (i < PROBE_COUNT - 1 && !signal?.aborted) {
      await abortableDelay(PROBE_SPACING_MS, signal);
    }
  }

  const wanIp = telemetry.wanIp || hunter.currentWanIp || null;

  return evaluatePreGameResult({
    wanIp,
    targetSubnet: hunter.targetSubnet || null,
    signal: telemetry.signal,
    preferredTower: hunter.preferredTower,
    frankfurtSamples,
    config: mergedConfig,
    isDemo: conn.mode === 'demo',
    timestamp: Date.now(),
  });
}
