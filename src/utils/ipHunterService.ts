/**
 * Deterministic, Cancellable IP Subnet Hunter FSM & Honest Tower Handover Monitor.
 * - Zero module-level setInterval timers.
 * - Strict octet-boundary & CIDR subnet matching (`10.8` NEVER matches `10.87.1.1`).
 * - Local per-run AbortController (never null-dereferenced on cancel).
 * - Uses `getActiveRouterClient().refreshDataConnection(signal)` (which guarantees data-ON recovery).
 * - Honest Alert-Only Tower Handover Monitor with 3-poll hysteresis (no fake auto-revert).
 * - Referentially stable `getSnapshot()` for `useSyncExternalStore`.
 */

import { useSyncExternalStore } from 'react';
import type { SignalInfo } from '../api/types';
import { connectionStore, getActiveRouterClient, toast } from '../core/state/appStore';
import { isRouterError } from '../core/transport/RouterTransport';
import { decodeTowerCell } from './bandInfo';

export type HunterStatus =
  | 'idle'
  | 'checking'
  | 'toggling_off'
  | 'waiting_detach'
  | 'toggling_on'
  | 'waiting_ip'
  | 'verifying'
  | 'matched'
  | 'failed'
  | 'cancelled';

export const HUNTER_STATUS_LABELS: Record<HunterStatus, string> = {
  idle: 'جاهز',
  checking: 'جاري فحص الـ IP الحالي...',
  toggling_off: 'جاري إيقاف البيانات مؤقتاً...',
  waiting_detach: 'بانتظار فصل جلسة البيانات...',
  toggling_on: 'جاري إعادة تشغيل البيانات...',
  waiting_ip: 'بانتظار اتصال الشبكة (901)...',
  verifying: 'جاري التحقق من عنوان WAN IP الجديد...',
  matched: 'تم العثور على النطاق المطلوب',
  failed: 'فشلت عملية الصيد',
  cancelled: 'تم إلغاء العملية',
};

export function isHuntingActive(status: HunterStatus): boolean {
  return (
    status === 'checking' ||
    status === 'toggling_off' ||
    status === 'waiting_detach' ||
    status === 'toggling_on' ||
    status === 'waiting_ip' ||
    status === 'verifying'
  );
}

export interface HuntAttempt {
  attempt: number;
  ip: string;
  matched: boolean;
  timestamp: number;
  timeFormatted: string;
  note?: string;
}

export interface PreferredTower {
  enodebId: string;
  cellId: string;
  sectorId: string;
  pci: string;
  band: string;
  dlFreqMhz?: string;
  plmn?: string;
  savedAt: string;
}

export interface CurrentTowerSnapshot {
  enodebId: string;
  cellId: string;
  sectorId: string;
  pci: string;
  band: string;
}

export interface TowerHandoverEvent {
  timestamp: number;
  timeFormatted: string;
  fromCellId: string;
  fromEnodebId: string;
  fromPci: string;
  toCellId: string;
  toEnodebId: string;
  toPci: string;
}

export interface IpHunterConfig {
  preferredSubnet: string; // e.g. "10.87.*" or "10.87." or "10.87.0.0/16"
  autoGuardEnabled: boolean; // Opt-in watchdog (Live + Authenticated only)
  maxAttempts: number; // 0 = unlimited (still protected by 3-error circuit breaker)
  delayBetweenAttemptsMs: number;
  towerMonitorEnabled: boolean;
  preferredTower: PreferredTower | null;
}

export interface IpHunterSnapshot {
  status: HunterStatus;
  statusLabel: string;
  isHunting: boolean;
  currentAttempt: number;
  maxAttempts: number;
  targetSubnet: string;
  currentWanIp: string;
  lastMatchedIp: string | null;
  lastError: string | null;
  consecutiveFailures: number;
  history: HuntAttempt[];
  config: IpHunterConfig;
  towerChanged: boolean;
  handoverStreak: number;
  currentTower: CurrentTowerSnapshot | null;
  preferredTower: PreferredTower | null;
  handoverHistory: TowerHandoverEvent[];
}

// ============================================================================
// Strict Octet-Boundary & CIDR IPv4 Subnet Matcher
// ============================================================================

const IPV4_REGEX = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

export function isValidIpv4(ip: string): boolean {
  const match = IPV4_REGEX.exec(ip.trim());
  if (!match) return false;
  for (let i = 1; i <= 4; i++) {
    const octet = Number(match[i]);
    if (!Number.isInteger(octet) || octet < 0 || octet > 255) return false;
  }
  return true;
}

function ipv4ToUint32(ip: string): number | null {
  const match = IPV4_REGEX.exec(ip.trim());
  if (!match) return null;
  let value = 0;
  for (let i = 1; i <= 4; i++) {
    const octet = Number(match[i]);
    if (!Number.isInteger(octet) || octet < 0 || octet > 255) return null;
    value = (value * 256 + octet) >>> 0;
  }
  return value >>> 0;
}

export function validateSubnetPattern(pattern: string): { valid: boolean; error?: string } {
  const trimmed = pattern.trim();
  if (!trimmed) {
    return { valid: false, error: 'يرجى إدخال نطاق IP مستهدف (مثال: 10.87.* أو 10.87.0.0/16)' };
  }

  // CIDR syntax: a.b.c.d/prefix
  if (trimmed.includes('/')) {
    const parts = trimmed.split('/');
    if (parts.length !== 2) {
      return { valid: false, error: 'صيغة CIDR غير صالحة (مثال: 10.87.0.0/16)' };
    }
    const [baseIp, prefixStr] = parts;
    if (!isValidIpv4(baseIp)) {
      return { valid: false, error: 'عنوان الشبكة في صيغة CIDR غير صالح' };
    }
    if (!/^\d{1,2}$/.test(prefixStr.trim())) {
      return { valid: false, error: 'قناع الشبكة يجب أن يكون رقماً بين 8 و 32' };
    }
    const prefix = Number(prefixStr.trim());
    if (prefix < 8 || prefix > 32) {
      return { valid: false, error: 'قناع الشبكة يجب أن يكون بين /8 و /32' };
    }
    return { valid: true };
  }

  // Octet-prefix / wildcard syntax: "10.87.*", "10.87.", "10.87", "10.87.26.*", "10.87.26.179"
  const rawWithoutTrailingDot = trimmed.replace(/\.+$/, '');
  const tokens = rawWithoutTrailingDot.split('.');
  if (tokens.length < 1 || tokens.length > 4) {
    return { valid: false, error: 'النطاق يجب أن يحتوي بين 1 و 4 مقاطع (Octets)' };
  }

  let hasNumericOctet = false;
  for (const tok of tokens) {
    if (tok === '*') continue;
    if (!/^\d{1,3}$/.test(tok)) {
      return { valid: false, error: `مقطع غير صالح في النطاق: "${tok}"` };
    }
    const num = Number(tok);
    if (num < 0 || num > 255) {
      return { valid: false, error: `قيمة المقطع يجب أن تكون بين 0 و 255: "${tok}"` };
    }
    hasNumericOctet = true;
  }

  if (!hasNumericOctet) {
    return { valid: false, error: 'يرجى تحديد مقطع رقمي واحد على الأقل في النطاق' };
  }

  return { valid: true };
}

/**
 * Matches an IPv4 address strictly on octet boundaries or CIDR bitmasks.
 * - `'10.87.*'`, `'10.87.'`, `'10.87'`, `'10.87.0.0/16'` all match `'10.87.26.179'`.
 * - `'10.8'` does NOT match `'10.87.1.1'`.
 */
export function matchIpSubnet(ip: string, pattern: string): boolean {
  const cleanIp = ip.trim();
  const cleanPattern = pattern.trim();
  if (!cleanIp || !cleanPattern || !isValidIpv4(cleanIp)) {
    return false;
  }

  // 1. CIDR matching
  if (cleanPattern.includes('/')) {
    const validation = validateSubnetPattern(cleanPattern);
    if (!validation.valid) return false;
    const [baseIp, prefixStr] = cleanPattern.split('/');
    const ipInt = ipv4ToUint32(cleanIp);
    const baseInt = ipv4ToUint32(baseIp);
    const prefix = Number(prefixStr.trim());
    if (ipInt === null || baseInt === null) return false;
    const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
    return ((ipInt & mask) >>> 0) === ((baseInt & mask) >>> 0);
  }

  // 2. Strict octet-boundary matching
  const validation = validateSubnetPattern(cleanPattern);
  if (!validation.valid) return false;

  const ipOctets = cleanIp.split('.').map(Number);
  const patternTokens = cleanPattern.replace(/\.+$/, '').split('.');

  for (let i = 0; i < patternTokens.length; i++) {
    const tok = patternTokens[i];
    if (tok === '*') continue;
    if (ipOctets[i] !== Number(tok)) {
      return false;
    }
  }

  return true;
}

// ============================================================================
// Constants & Safe Per-Key Storage
// ============================================================================

const STORAGE_KEYS = {
  CONFIG: 'hmanager_ip_hunter_config_v2',
  HANDOVER_HISTORY: 'hmanager_tower_handovers_v2',
} as const;

const DEFAULT_CONFIG: IpHunterConfig = {
  preferredSubnet: '10.87.*',
  autoGuardEnabled: false,
  maxAttempts: 15,
  delayBetweenAttemptsMs: 1800,
  towerMonitorEnabled: false,
  preferredTower: null,
};

const MAX_CONSECUTIVE_FAILURES = 3;
const WATCHDOG_COOLDOWN_MS = 30_000;
const HANDOVER_HYSTERESIS_POLLS = 3;
const STATUS_POLL_TIMEOUT_LIVE_MS = 22_000;
const STATUS_POLL_TIMEOUT_DEMO_MS = 2_000;

function formatTimeNow(): string {
  return new Date().toLocaleTimeString('ar-IQ', { hour12: false });
}

function abortableDelay(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(new Error('ABORTED'));
  }
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('ABORTED'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function safeLoadConfig(): IpHunterConfig {
  if (typeof localStorage === 'undefined') return { ...DEFAULT_CONFIG };
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CONFIG);
    if (!raw) return { ...DEFAULT_CONFIG };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...DEFAULT_CONFIG };
    }
    const obj = parsed as Record<string, unknown>;

    let preferredTower: PreferredTower | null = null;
    if (obj.preferredTower && typeof obj.preferredTower === 'object' && !Array.isArray(obj.preferredTower)) {
      const t = obj.preferredTower as Record<string, unknown>;
      if (typeof t.cellId === 'string' && t.cellId.trim()) {
        preferredTower = {
          enodebId: typeof t.enodebId === 'string' ? t.enodebId : '',
          cellId: t.cellId,
          sectorId: typeof t.sectorId === 'string' ? t.sectorId : '',
          pci: typeof t.pci === 'string' ? t.pci : '',
          band: typeof t.band === 'string' ? t.band : '',
          dlFreqMhz: typeof t.dlFreqMhz === 'string' ? t.dlFreqMhz : undefined,
          plmn: typeof t.plmn === 'string' ? t.plmn : undefined,
          savedAt: typeof t.savedAt === 'string' ? t.savedAt : '',
        };
      }
    }

    const maxAttemptsRaw = typeof obj.maxAttempts === 'number' && Number.isFinite(obj.maxAttempts)
      ? Math.max(0, Math.min(100, Math.round(obj.maxAttempts)))
      : DEFAULT_CONFIG.maxAttempts;

    const delayRaw =
      typeof obj.delayBetweenAttemptsMs === 'number' && Number.isFinite(obj.delayBetweenAttemptsMs)
        ? Math.max(800, Math.min(15_000, Math.round(obj.delayBetweenAttemptsMs)))
        : DEFAULT_CONFIG.delayBetweenAttemptsMs;

    return {
      preferredSubnet:
        typeof obj.preferredSubnet === 'string' && obj.preferredSubnet.trim()
          ? obj.preferredSubnet.trim()
          : DEFAULT_CONFIG.preferredSubnet,
      autoGuardEnabled: typeof obj.autoGuardEnabled === 'boolean' ? obj.autoGuardEnabled : false,
      maxAttempts: maxAttemptsRaw,
      delayBetweenAttemptsMs: delayRaw,
      towerMonitorEnabled:
        typeof obj.towerMonitorEnabled === 'boolean' ? obj.towerMonitorEnabled && Boolean(preferredTower) : false,
      preferredTower,
    };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

function safeLoadHandovers(): TowerHandoverEvent[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.HANDOVER_HISTORY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is TowerHandoverEvent =>
          Boolean(item) &&
          typeof item === 'object' &&
          typeof (item as TowerHandoverEvent).timestamp === 'number' &&
          typeof (item as TowerHandoverEvent).toCellId === 'string'
      )
      .slice(0, 20);
  } catch {
    return [];
  }
}

function safePersist(key: string, value: unknown): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

// ============================================================================
// IP Hunter & Tower Handover Monitor Service
// ============================================================================

class IpHunterService {
  private config: IpHunterConfig;
  private status: HunterStatus = 'idle';
  private currentAttempt = 0;
  private currentWanIp = '';
  private lastMatchedIp: string | null = null;
  private lastError: string | null = null;
  private consecutiveFailures = 0;
  private history: HuntAttempt[] = [];

  private activeController: AbortController | null = null;
  private lastWatchdogTriggerAt = 0;

  private currentTower: CurrentTowerSnapshot | null = null;
  private towerChanged = false;
  private handoverStreak = 0;
  private handoverHistory: TowerHandoverEvent[];

  private listeners = new Set<() => void>();
  private snapshot: IpHunterSnapshot;

  constructor() {
    this.config = safeLoadConfig();
    this.handoverHistory = safeLoadHandovers();
    this.snapshot = this.buildSnapshot();
  }

  // --------------------------------------------------------------------------
  // useSyncExternalStore API (Referentially Stable Snapshot)
  // --------------------------------------------------------------------------

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): IpHunterSnapshot => this.snapshot;

  private buildSnapshot(): IpHunterSnapshot {
    return {
      status: this.status,
      statusLabel: HUNTER_STATUS_LABELS[this.status],
      isHunting: isHuntingActive(this.status),
      currentAttempt: this.currentAttempt,
      maxAttempts: this.config.maxAttempts,
      targetSubnet: this.config.preferredSubnet,
      currentWanIp: this.currentWanIp,
      lastMatchedIp: this.lastMatchedIp,
      lastError: this.lastError,
      consecutiveFailures: this.consecutiveFailures,
      history: this.history.slice(),
      config: { ...this.config },
      towerChanged: this.towerChanged,
      handoverStreak: this.handoverStreak,
      currentTower: this.currentTower ? { ...this.currentTower } : null,
      preferredTower: this.config.preferredTower ? { ...this.config.preferredTower } : null,
      handoverHistory: this.handoverHistory.slice(),
    };
  }

  private commit(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('[IpHunter] listener error:', err);
      }
    }
  }

  public getConfig(): IpHunterConfig {
    return { ...this.config };
  }

  public updateConfig(partial: Partial<IpHunterConfig>): void {
    const next: IpHunterConfig = {
      ...this.config,
      ...partial,
    };
    if (typeof partial.preferredSubnet === 'string') {
      next.preferredSubnet = partial.preferredSubnet.trim();
    }
    if (typeof partial.maxAttempts === 'number' && Number.isFinite(partial.maxAttempts)) {
      next.maxAttempts = Math.max(0, Math.min(100, Math.round(partial.maxAttempts)));
    }
    if (
      typeof partial.delayBetweenAttemptsMs === 'number' &&
      Number.isFinite(partial.delayBetweenAttemptsMs)
    ) {
      next.delayBetweenAttemptsMs = Math.max(
        800,
        Math.min(15_000, Math.round(partial.delayBetweenAttemptsMs))
      );
    }
    this.config = next;
    safePersist(STORAGE_KEYS.CONFIG, this.config);
    this.commit();
  }

  // --------------------------------------------------------------------------
  // Deterministic IP Hunter FSM
  // --------------------------------------------------------------------------

  private setPhase(status: HunterStatus, error: string | null = this.lastError): void {
    if (this.status === status && this.lastError === error) return;
    this.status = status;
    this.lastError = error;
    this.commit();
  }

  private recordAttempt(attempt: number, ip: string, matched: boolean, note?: string): void {
    const entry: HuntAttempt = {
      attempt,
      ip,
      matched,
      timestamp: Date.now(),
      timeFormatted: formatTimeNow(),
      note,
    };
    this.history = [entry, ...this.history].slice(0, 30);
    this.commit();
  }

  private async waitForConnection901(signal: AbortSignal, isDemo: boolean): Promise<boolean> {
    const client = getActiveRouterClient();
    const deadline =
      Date.now() + (isDemo ? STATUS_POLL_TIMEOUT_DEMO_MS : STATUS_POLL_TIMEOUT_LIVE_MS);
    const pollStepMs = isDemo ? 250 : 1200;

    while (!signal.aborted && Date.now() < deadline) {
      try {
        const st = await client.getStatus(signal);
        if (st.connectionStatus === 901) {
          return true;
        }
      } catch (err) {
        if (signal.aborted) return false;
        if (isRouterError(err) && err.code === 'AUTH_REQUIRED') {
          throw err;
        }
      }
      await abortableDelay(pollStepMs, signal);
    }

    return false;
  }

  private async readCurrentWanIp(signal: AbortSignal): Promise<string> {
    const client = getActiveRouterClient();
    let ip = '';
    try {
      ip = (await client.getWanIp(signal)).trim();
    } catch (err) {
      if (isRouterError(err) && err.code === 'AUTH_REQUIRED') throw err;
    }

    if (!isValidIpv4(ip)) {
      try {
        const info = await client.getDeviceInfo(signal);
        ip = (info.wanIpAddress || '').trim();
      } catch (err) {
        if (isRouterError(err) && err.code === 'AUTH_REQUIRED') throw err;
      }
    }

    return isValidIpv4(ip) ? ip : '';
  }

  public async startHunting(targetSubnet?: string, maxAttempts?: number): Promise<boolean> {
    if (isHuntingActive(this.status)) {
      return false;
    }

    const conn = connectionStore.getSnapshot();
    if (conn.mode === 'live' && conn.phase !== 'AUTHENTICATED') {
      const errMsg = 'يجب تسجيل الدخول والاتصال بالراوتر قبل بدء صيد الـ IP';
      this.setPhase('failed', errMsg);
      toast.warning('تعذر بدء صيد الـ IP', errMsg);
      return false;
    }

    if (typeof targetSubnet === 'string') {
      this.config = { ...this.config, preferredSubnet: targetSubnet.trim() };
    }
    if (typeof maxAttempts === 'number' && Number.isFinite(maxAttempts)) {
      this.config = {
        ...this.config,
        maxAttempts: Math.max(0, Math.min(100, Math.round(maxAttempts))),
      };
    }
    safePersist(STORAGE_KEYS.CONFIG, this.config);

    const target = this.config.preferredSubnet.trim();
    const validation = validateSubnetPattern(target);
    if (!validation.valid) {
      this.setPhase('failed', validation.error || 'صيغة النطاق غير صالحة');
      toast.error('نطاق IP غير صالح', validation.error);
      return false;
    }

    // Per-run local AbortController — NEVER dereferenced via mutable `this.activeController`
    const controller = new AbortController();
    const signal = controller.signal;
    this.activeController = controller;

    // Cancel automatically if session mode changes or auth/connectivity drops
    const startMode = conn.mode;
    const unsubConn = connectionStore.subscribe(() => {
      const nextConn = connectionStore.getSnapshot();
      if (
        nextConn.mode !== startMode ||
        (nextConn.mode === 'live' && nextConn.phase !== 'AUTHENTICATED')
      ) {
        controller.abort();
      }
    });

    this.currentAttempt = 0;
    this.consecutiveFailures = 0;
    this.lastError = null;
    this.history = [];
    this.setPhase('checking', null);

    const client = getActiveRouterClient();
    const isDemo = conn.mode === 'demo';
    const limit = this.config.maxAttempts;

    try {
      // Step 1: Check existing WAN IP first
      try {
        const initialIp = await this.readCurrentWanIp(signal);
        if (signal.aborted) {
          this.setPhase('cancelled', null);
          return false;
        }
        if (initialIp) {
          this.currentWanIp = initialIp;
          if (matchIpSubnet(initialIp, target)) {
            this.currentAttempt = 1;
            this.lastMatchedIp = initialIp;
            this.recordAttempt(1, initialIp, true, 'الـ IP الحالي يطابق النطاق بالفعل');
            this.setPhase('matched', null);
            toast.success('الـ IP الحالي مطابق!', `العنوان الحالي ${initialIp} ضمن النطاق ${target}`);
            return true;
          }
        }
      } catch (err) {
        if (signal.aborted) {
          this.setPhase('cancelled', null);
          return false;
        }
        if (isRouterError(err) && err.code === 'AUTH_REQUIRED') {
          this.setPhase('failed', err.message);
          toast.error('انتهت جلسة الدخول', err.message);
          return false;
        }
      }

      // Step 2: Deterministic hunt loop
      while (!signal.aborted) {
        this.currentAttempt++;
        this.setPhase('toggling_off', null);

        try {
          // refreshDataConnection guarantees `finally { toggleData(true) }` recovery
          const refreshPromise = client.refreshDataConnection(signal);

          // Provide clean intermediate phase transitions while modem detaches & re-attaches
          const detachTimer = setTimeout(() => {
            if (!signal.aborted && this.status === 'toggling_off') {
              this.setPhase('waiting_detach', null);
            }
          }, isDemo ? 120 : 600);

          const attachTimer = setTimeout(() => {
            if (!signal.aborted && (this.status === 'waiting_detach' || this.status === 'toggling_off')) {
              this.setPhase('toggling_on', null);
            }
          }, isDemo ? 240 : 1400);

          let refreshRes;
          try {
            refreshRes = await refreshPromise;
          } finally {
            clearTimeout(detachTimer);
            clearTimeout(attachTimer);
          }

          if (signal.aborted) break;

          if (!refreshRes.ok) {
            this.consecutiveFailures++;
            const errNote = refreshRes.error || 'فشل إعادة تشغيل بيانات الشريحة';
            this.recordAttempt(this.currentAttempt, 'فشل التجديد', false, errNote);

            if (refreshRes.code === 'AUTH_REQUIRED') {
              this.setPhase('failed', errNote);
              toast.error('توقف صيد الـ IP', errNote);
              return false;
            }
          } else {
            // Wait for ConnectionStatus === 901 with bounded timeout
            this.setPhase('waiting_ip', null);
            await this.waitForConnection901(signal, isDemo);
            if (signal.aborted) break;

            // Verify newly assigned WAN IP
            this.setPhase('verifying', null);
            const newIp = await this.readCurrentWanIp(signal);
            if (signal.aborted) break;

            if (newIp) {
              this.consecutiveFailures = 0;
              this.currentWanIp = newIp;
              const matched = matchIpSubnet(newIp, target);
              this.recordAttempt(this.currentAttempt, newIp, matched);

              if (matched) {
                this.lastMatchedIp = newIp;
                this.setPhase('matched', null);
                toast.success('تم اصطياد الـ IP بنجاح!', `العنوان الجديد: ${newIp}`);
                return true;
              }
            } else {
              this.consecutiveFailures++;
              this.recordAttempt(this.currentAttempt, 'لم يتم استلام IP', false, 'انتهت مهلة انتظار IP');
            }
          }
        } catch (err) {
          if (signal.aborted) break;

          if (isRouterError(err) && err.code === 'AUTH_REQUIRED') {
            this.setPhase('failed', err.message);
            toast.error('توقف صيد الـ IP', err.message);
            return false;
          }

          this.consecutiveFailures++;
          const msg = isRouterError(err)
            ? err.message
            : err instanceof Error
              ? err.message
              : 'خطأ في الاتصال بالراوتر';
          this.recordAttempt(this.currentAttempt, 'خطأ بالاتصال', false, msg);
        }

        // Circuit breaker: stop after 3 consecutive network/auth/IP failures
        if (this.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          const cbMsg = `تم إيقاف الصيد تلقائياً بعد ${MAX_CONSECUTIVE_FAILURES} أخطاء متتالية في الاتصال أو جلب الـ IP.`;
          this.setPhase('failed', cbMsg);
          toast.error('توقف قاطع الأمان لصيد الـ IP', cbMsg);
          return false;
        }

        // Max attempts check
        if (limit > 0 && this.currentAttempt >= limit) {
          const maxMsg = `انتهت ${limit} محاولة دون الحصول على النطاق ${target}.`;
          this.setPhase('failed', maxMsg);
          toast.warning('انتهت محاولات صيد الـ IP', maxMsg);
          return false;
        }

        // Cooldown pause before next cycle
        try {
          await abortableDelay(isDemo ? 350 : this.config.delayBetweenAttemptsMs, signal);
        } catch {
          break;
        }
      }

      if (isHuntingActive(this.status)) {
        this.setPhase('cancelled', null);
      }
      return false;
    } finally {
      unsubConn();
      if (this.activeController === controller) {
        this.activeController = null;
      }
    }
  }

  public cancelHunting(): void {
    if (this.activeController) {
      this.activeController.abort();
    }
    if (isHuntingActive(this.status)) {
      this.setPhase('cancelled', null);
    }
  }

  public resetStatus(): void {
    if (isHuntingActive(this.status)) return;
    this.lastError = null;
    this.consecutiveFailures = 0;
    this.setPhase('idle', null);
  }

  // --------------------------------------------------------------------------
  // Safe IP Watchdog (Opt-in, Live + Authenticated Only, Re-Arm Required)
  // --------------------------------------------------------------------------

  public checkIpWatchdog(currentIp: string): void {
    const cleanIp = (currentIp || '').trim();
    if (isValidIpv4(cleanIp) && cleanIp !== this.currentWanIp) {
      this.currentWanIp = cleanIp;
      this.commit();
    }

    if (!this.config.autoGuardEnabled) return;

    const conn = connectionStore.getSnapshot();
    if (conn.mode !== 'live' || conn.phase !== 'AUTHENTICATED') return;

    // Require explicit user re-arm after cancellation or failure
    if (isHuntingActive(this.status) || this.status === 'cancelled' || this.status === 'failed') {
      return;
    }

    if (!isValidIpv4(cleanIp) || !this.config.preferredSubnet) return;

    const now = Date.now();
    if (now - this.lastWatchdogTriggerAt < WATCHDOG_COOLDOWN_MS) {
      return;
    }

    if (!matchIpSubnet(cleanIp, this.config.preferredSubnet)) {
      this.lastWatchdogTriggerAt = now;
      toast.info(
        'حارس نطاق الـ IP',
        `تغيّر الـ IP إلى ${cleanIp} خارج النطاق ${this.config.preferredSubnet}. جاري إعادة الصيد...`
      );
      void this.startHunting(this.config.preferredSubnet, this.config.maxAttempts);
    }
  }

  // --------------------------------------------------------------------------
  // Honest Tower Handover Monitor (Alert-Only with 3-Poll Hysteresis)
  // --------------------------------------------------------------------------

  public savePreferredTower(signal: SignalInfo, plmn?: string): void {
    const effectivePlmn = plmn || signal.plmn || '';
    const tower = decodeTowerCell(signal.cellId, signal.pci, signal.tac, effectivePlmn);

    const saved: PreferredTower = {
      enodebId: tower.enodebId > 0 ? String(tower.enodebId) : signal.enodebId || '',
      cellId: String(signal.cellId || '').trim(),
      sectorId: tower.eci > 0 ? String(tower.sectorId) : signal.shortCellId || '',
      pci: tower.pci !== null ? String(tower.pci) : String(signal.pci || '').trim(),
      band: String(signal.band || '').trim(),
      dlFreqMhz: signal.dlFreqMhz || signal.arfcn || undefined,
      plmn: effectivePlmn || undefined,
      savedAt: formatTimeNow(),
    };

    this.config = {
      ...this.config,
      preferredTower: saved,
      towerMonitorEnabled: true,
    };
    this.towerChanged = false;
    this.handoverStreak = 0;
    safePersist(STORAGE_KEYS.CONFIG, this.config);
    this.commit();
    toast.success(
      'تم حفظ البرج المرجعي للمراقبة',
      `eNodeB: ${saved.enodebId || '—'} | Sector: ${saved.sectorId || '—'} | PCI: ${saved.pci || '—'}`
    );
  }

  /** Alias kept for ergonomics */
  public savePreferredTowerFromSignal(signal: SignalInfo, plmn?: string): void {
    this.savePreferredTower(signal, plmn);
  }

  public clearPreferredTower(): void {
    this.config = {
      ...this.config,
      preferredTower: null,
      towerMonitorEnabled: false,
    };
    this.towerChanged = false;
    this.handoverStreak = 0;
    safePersist(STORAGE_KEYS.CONFIG, this.config);
    this.commit();
  }

  public clearHandoverHistory(): void {
    this.handoverHistory = [];
    safePersist(STORAGE_KEYS.HANDOVER_HISTORY, []);
    this.commit();
  }

  /**
   * Monitors cell tower changes honestly with 3-poll hysteresis.
   * NEVER triggers fake auto-revert or drops mobile data.
   */
  public checkTowerHandover(signal: SignalInfo | null): { towerChanged: boolean; details?: string } {
    if (!signal || !signal.cellId) {
      return { towerChanged: this.towerChanged };
    }

    const tower = decodeTowerCell(signal.cellId, signal.pci, signal.tac, signal.plmn);
    const nextCurr: CurrentTowerSnapshot = {
      enodebId: tower.enodebId > 0 ? String(tower.enodebId) : signal.enodebId || '',
      cellId: String(signal.cellId || '').trim(),
      sectorId: tower.eci > 0 ? String(tower.sectorId) : signal.shortCellId || '',
      pci: tower.pci !== null ? String(tower.pci) : String(signal.pci || '').trim(),
      band: String(signal.band || '').trim(),
    };

    const currChanged =
      !this.currentTower ||
      this.currentTower.enodebId !== nextCurr.enodebId ||
      this.currentTower.cellId !== nextCurr.cellId ||
      this.currentTower.sectorId !== nextCurr.sectorId ||
      this.currentTower.pci !== nextCurr.pci ||
      this.currentTower.band !== nextCurr.band;

    if (currChanged) {
      this.currentTower = nextCurr;
    }

    const pref = this.config.preferredTower;
    if (!this.config.towerMonitorEnabled || !pref) {
      const wasChanged = this.towerChanged || this.handoverStreak > 0;
      this.towerChanged = false;
      this.handoverStreak = 0;
      if (currChanged || wasChanged) {
        this.commit();
      }
      return { towerChanged: false };
    }

    const cellMismatch = Boolean(pref.cellId && nextCurr.cellId && pref.cellId !== nextCurr.cellId);
    const enodebMismatch = Boolean(
      pref.enodebId && nextCurr.enodebId && pref.enodebId !== nextCurr.enodebId
    );
    const pciMismatch = Boolean(pref.pci !== '' && nextCurr.pci !== '' && pref.pci !== nextCurr.pci);
    const isMismatchNow = cellMismatch || enodebMismatch || pciMismatch;

    let stateChanged = currChanged;

    if (isMismatchNow) {
      const prevStreak = this.handoverStreak;
      this.handoverStreak = Math.min(HANDOVER_HYSTERESIS_POLLS, this.handoverStreak + 1);
      if (this.handoverStreak !== prevStreak) stateChanged = true;

      if (this.handoverStreak >= HANDOVER_HYSTERESIS_POLLS && !this.towerChanged) {
        this.towerChanged = true;
        stateChanged = true;

        const event: TowerHandoverEvent = {
          timestamp: Date.now(),
          timeFormatted: formatTimeNow(),
          fromCellId: pref.cellId,
          fromEnodebId: pref.enodebId,
          fromPci: pref.pci,
          toCellId: nextCurr.cellId,
          toEnodebId: nextCurr.enodebId,
          toPci: nextCurr.pci,
        };
        this.handoverHistory = [event, ...this.handoverHistory].slice(0, 20);
        safePersist(STORAGE_KEYS.HANDOVER_HISTORY, this.handoverHistory);

        toast.warning(
          'تنبيه تغيّر برج الاتصال (Handover)',
          `انتقل الراوتر من eNodeB ${pref.enodebId || '—'} (PCI ${pref.pci || '—'}) إلى eNodeB ${nextCurr.enodebId || '—'} (PCI ${nextCurr.pci || '—'})`
        );
      }
    } else {
      if (this.handoverStreak !== 0 || this.towerChanged) {
        this.handoverStreak = 0;
        this.towerChanged = false;
        stateChanged = true;
      }
    }

    if (stateChanged) {
      this.commit();
    }

    return {
      towerChanged: this.towerChanged,
      details: this.towerChanged
        ? `البرج الحالي (eNodeB: ${nextCurr.enodebId || '—'}, PCI: ${nextCurr.pci || '—'}) يختلف عن البرج المرجعي (eNodeB: ${pref.enodebId || '—'}, PCI: ${pref.pci || '—'})`
        : undefined,
    };
  }
}

export const ipHunterService = new IpHunterService();

export function useIpHunter(): IpHunterSnapshot {
  return useSyncExternalStore(
    ipHunterService.subscribe,
    ipHunterService.getSnapshot,
    ipHunterService.getSnapshot
  );
}
