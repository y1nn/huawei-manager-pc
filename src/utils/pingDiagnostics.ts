/**
 * Honest Network Diagnostics & Speed Test Engine (Web & Capacitor Android).
 * - Uses pure TCP SYN-ACK probes via `HuaweiNet.tcpPing` on Android and `/api-ping` on Web.
 * - Matches the exact allowlisted regional hosts in `server/tcpPingMiddleware.ts`.
 * - Zero fake latency or speed fallbacks in Live mode.
 */

import { connectionStore } from '../core/state/appStore';
import { HuaweiNet, isNativeAndroid } from '../core/transport/nativeNet';

export type TargetCategory = 'all' | 'gateway' | 'eu_cloud' | 'mena_dns';
export type PingTargetCategory = Exclude<TargetCategory, 'all'>;

export interface PingTarget {
  id: string;
  name: string;
  host: string;
  /** Alias for `host` kept for UI compatibility */
  ip: string;
  port: number;
  category: PingTargetCategory;
  region: string;
  provider: string;
  description: string;
  iconType: 'router' | 'cloudflare' | 'google' | 'globe' | 'gamepad' | 'shield' | 'zap';
}

export interface PingProbeResult {
  ok: boolean;
  latencyMs: number | null;
  error?: string;
  simulated?: boolean;
}

export interface PingSample {
  timestamp: number;
  latency: number | null;
  success: boolean;
  error?: string;
}

export type PingQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'offline';

export interface PingStats {
  targetId: string;
  targetName: string;
  targetHost: string;
  targetIp: string;
  port: number;
  category: PingTargetCategory;
  region: string;
  provider: string;
  currentLatency: number | null;
  avgLatency: number | null;
  minLatency: number | null;
  maxLatency: number | null;
  jitter: number;
  packetLoss: number;
  totalSent: number;
  totalReceived: number;
  history: number[];
  quality: PingQuality;
  qualityLabel: string;
  color: string;
}

export type SpeedTestStage = 'idle' | 'ping' | 'download' | 'upload' | 'completed' | 'error';

export interface SpeedTestState {
  ok: boolean;
  isDemo: boolean;
  stage: SpeedTestStage;
  progress: number; // 0 to 100
  ping: number | null; // ms
  jitter: number; // ms
  downloadSpeed: number; // Mbps
  uploadSpeed: number; // Mbps
  instantSpeed: number; // Mbps
  peakDownload: number; // Mbps
  peakUpload: number; // Mbps
  bytesDownloaded: number;
  bytesUploaded: number;
  elapsedTime: number; // seconds
  error?: string;
}

export interface NetworkQualityAssessment {
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F' | '—';
  score: number | null;
  label: string;
  color: string;
  title: string;
  description: string;
  gamingStatus: { label: string; ok: boolean; desc: string };
  streamingStatus: { label: string; ok: boolean; desc: string };
  voiceStatus: { label: string; ok: boolean; desc: string };
  browsingStatus: { label: string; ok: boolean; desc: string };
}

function createBaseTargets(routerHost: string): PingTarget[] {
  const safeHost = routerHost.trim() || '192.168.8.1';
  return [
    // --- البوابة (Gateway) ---
    {
      id: 'gateway',
      name: 'بوابة الراوتر المحلية (Gateway)',
      host: safeHost,
      ip: safeHost,
      port: 80,
      category: 'gateway',
      region: 'محلي (LAN / Wi-Fi)',
      provider: 'Huawei Router',
      description: 'فحص TCP مباشر إلى الراوتر لقياس استقرار الشبكة الداخلية بدون تحميل صفحات',
      iconType: 'router',
    },

    // --- أوروبا للألعاب والسحابة (EU Gaming & Cloud) ---
    {
      id: 'eu_frankfurt_aws',
      name: 'ألمانيا — فرانكفورت (AWS eu-central-1)',
      host: 'dynamodb.eu-central-1.amazonaws.com',
      ip: 'dynamodb.eu-central-1.amazonaws.com',
      port: 443,
      category: 'eu_cloud',
      region: 'ألمانيا 🇩🇪 (فرانكفورت)',
      provider: 'AWS Frankfurt (Fortnite / CoD / Apex)',
      description: 'مركز بيانات AWS في فرانكفورت — المرجع الرئيسي لبنج الألعاب الأوروبية',
      iconType: 'gamepad',
    },
    {
      id: 'eu_frankfurt_azure',
      name: 'ألمانيا — فرانكفورت (Azure Germany West)',
      host: 'germanywestcentral.blob.core.windows.net',
      ip: 'germanywestcentral.blob.core.windows.net',
      port: 443,
      category: 'eu_cloud',
      region: 'ألمانيا 🇩🇪 (فرانكفورت)',
      provider: 'Microsoft Azure Germany',
      description: 'نقطة اتصال Azure فرانكفورت لألعاب Xbox وسحابة مايكروسوفت في ألمانيا',
      iconType: 'gamepad',
    },
    {
      id: 'eu_frankfurt_gcp',
      name: 'ألمانيا — فرانكفورت (Google Cloud eu-west3)',
      host: 'europe-west3-compute.googleapis.com',
      ip: 'europe-west3-compute.googleapis.com',
      port: 443,
      category: 'eu_cloud',
      region: 'ألمانيا 🇩🇪 (فرانكفورت)',
      provider: 'Google Cloud Frankfurt',
      description: 'مركز بيانات Google Cloud في فرانكفورت لفحص المسار الأوروبي المركزي',
      iconType: 'globe',
    },
    {
      id: 'eu_paris_aws',
      name: 'فرنسا — باريس (AWS eu-west-3)',
      host: 'dynamodb.eu-west-3.amazonaws.com',
      ip: 'dynamodb.eu-west-3.amazonaws.com',
      port: 443,
      category: 'eu_cloud',
      region: 'فرنسا 🇫🇷 (باريس)',
      provider: 'AWS Paris (R6 / Ubisoft / Valorant)',
      description: 'مركز بيانات AWS في باريس لقياس استجابة سيرفرات غرب أوروبا',
      iconType: 'gamepad',
    },
    {
      id: 'eu_paris_gcp',
      name: 'فرنسا — باريس (Google Cloud eu-west9)',
      host: 'europe-west9-compute.googleapis.com',
      ip: 'europe-west9-compute.googleapis.com',
      port: 443,
      category: 'eu_cloud',
      region: 'فرنسا 🇫🇷 (باريس)',
      provider: 'Google Cloud Paris',
      description: 'نقطة اتصال Google Cloud في باريس لخدمات البث والألعاب السحابية',
      iconType: 'globe',
    },
    {
      id: 'eu_london_aws',
      name: 'بريطانيا — لندن (AWS eu-west-2)',
      host: 'dynamodb.eu-west-2.amazonaws.com',
      ip: 'dynamodb.eu-west-2.amazonaws.com',
      port: 443,
      category: 'eu_cloud',
      region: 'بريطانيا 🇬🇧 (لندن)',
      provider: 'AWS London',
      description: 'مركز بيانات AWS في لندن لفحص مسار المملكة المتحدة للألعاب التنافسية',
      iconType: 'zap',
    },
    {
      id: 'eu_london_azure',
      name: 'بريطانيا — لندن (Azure UK South)',
      host: 'uksouth.blob.core.windows.net',
      ip: 'uksouth.blob.core.windows.net',
      port: 443,
      category: 'eu_cloud',
      region: 'بريطانيا 🇬🇧 (لندن)',
      provider: 'Microsoft Azure UK South',
      description: 'مركز بيانات مايكروسوفت في جنوب بريطانيا لخدمات Xbox والسحابة',
      iconType: 'gamepad',
    },
    {
      id: 'eu_amsterdam_azure',
      name: 'هولندا — أمستردام (Azure West Europe)',
      host: 'westeurope.blob.core.windows.net',
      ip: 'westeurope.blob.core.windows.net',
      port: 443,
      category: 'eu_cloud',
      region: 'هولندا 🇳🇱 (أمستردام)',
      provider: 'Microsoft Azure Netherlands',
      description: 'نقطة Azure غرب أوروبا في هولندا — عقدة رئيسية للألعاب والتبادل الأوروبي',
      iconType: 'gamepad',
    },
    {
      id: 'eu_amsterdam_gcp',
      name: 'هولندا — أمستردام (Google Cloud eu-west4)',
      host: 'europe-west4-compute.googleapis.com',
      ip: 'europe-west4-compute.googleapis.com',
      port: 443,
      category: 'eu_cloud',
      region: 'هولندا 🇳🇱 (أمستردام)',
      provider: 'Google Cloud Netherlands',
      description: 'مركز بيانات Google Cloud في هولندا لقياس مسار شمال غرب أوروبا',
      iconType: 'globe',
    },
    {
      id: 'eu_madrid_aws',
      name: 'إسبانيا — مدريد (AWS eu-south-2)',
      host: 'dynamodb.eu-south-2.amazonaws.com',
      ip: 'dynamodb.eu-south-2.amazonaws.com',
      port: 443,
      category: 'eu_cloud',
      region: 'إسبانيا 🇪🇸 (مدريد)',
      provider: 'AWS Madrid',
      description: 'مركز بيانات AWS في مدريد لفحص مسار جنوب غرب أوروبا',
      iconType: 'globe',
    },
    {
      id: 'eu_stockholm_aws',
      name: 'السويد — ستوكهولم (AWS eu-north-1)',
      host: 'dynamodb.eu-north-1.amazonaws.com',
      ip: 'dynamodb.eu-north-1.amazonaws.com',
      port: 443,
      category: 'eu_cloud',
      region: 'السويد 🇸🇪 (ستوكهولم)',
      provider: 'AWS Stockholm',
      description: 'مركز بيانات AWS في ستوكهولم لقياس مسار شمال أوروبا',
      iconType: 'globe',
    },
    {
      id: 'eu_ireland_aws',
      name: 'إيرلندا — دبلن (AWS eu-west-1)',
      host: 'dynamodb.eu-west-1.amazonaws.com',
      ip: 'dynamodb.eu-west-1.amazonaws.com',
      port: 443,
      category: 'eu_cloud',
      region: 'إيرلندا 🇮🇪 (دبلن)',
      provider: 'AWS Ireland',
      description: 'مركز بيانات AWS في دبلن لخدمات الألعاب والاستضافة الأوروبية',
      iconType: 'globe',
    },

    // --- الشرق الأوسط وDNS (MENA & DNS) ---
    {
      id: 'me_bahrain_aws',
      name: 'البحرين — الشرق الأوسط (AWS me-south-1)',
      host: 'dynamodb.me-south-1.amazonaws.com',
      ip: 'dynamodb.me-south-1.amazonaws.com',
      port: 443,
      category: 'mena_dns',
      region: 'البحرين 🇧🇭 (الشرق الأوسط)',
      provider: 'AWS Middle East (Bahrain)',
      description: 'أقرب مركز بيانات AWS للشرق الأوسط والخليج والعراق لألعاب سيرفر الشرق الأوسط',
      iconType: 'zap',
    },
    {
      id: 'dns_cloudflare',
      name: 'Cloudflare DNS (1.1.1.1)',
      host: '1.1.1.1',
      ip: '1.1.1.1',
      port: 443,
      category: 'mena_dns',
      region: 'عالمي (Anycast)',
      provider: 'Cloudflare',
      description: 'شبكة Cloudflare Anycast لقياس استجابة أقرب عقدة إنترنت',
      iconType: 'cloudflare',
    },
    {
      id: 'dns_google',
      name: 'Google Public DNS (8.8.8.8)',
      host: '8.8.8.8',
      ip: '8.8.8.8',
      port: 443,
      category: 'mena_dns',
      region: 'عالمي (Anycast)',
      provider: 'Google',
      description: 'خادم Google DNS العالمي لفحص استقرار المسار الخارجي',
      iconType: 'google',
    },
    {
      id: 'dns_quad9',
      name: 'Quad9 Secure DNS (9.9.9.9)',
      host: '9.9.9.9',
      ip: '9.9.9.9',
      port: 443,
      category: 'mena_dns',
      region: 'أوروبا / عالمي (Anycast)',
      provider: 'Quad9',
      description: 'خادم Quad9 الآمن لفحص استقرار الاتصال بالإنترنت',
      iconType: 'shield',
    },
  ];
}

export const DEFAULT_PING_TARGETS: PingTarget[] = createBaseTargets('192.168.8.1');

/**
 * Returns the full allowlisted target list with the Gateway host dynamically bound to `connectionStore`.
 */
export function getPingTargets(routerHost?: string): PingTarget[] {
  const host = routerHost || connectionStore.getSnapshot().routerHost || '192.168.8.1';
  return createBaseTargets(host);
}

// ============================================================================
// Pure Metrics Calculations
// ============================================================================

export function calculateJitter(latencies: (number | null)[]): number {
  const valid = latencies.filter((l): l is number => l !== null && Number.isFinite(l) && l >= 0);
  if (valid.length < 2) return 0;

  let totalDiff = 0;
  for (let i = 1; i < valid.length; i++) {
    totalDiff += Math.abs(valid[i] - valid[i - 1]);
  }
  return Math.round((totalDiff / (valid.length - 1)) * 10) / 10;
}

export function calculatePacketLoss(totalSent: number, totalReceived: number): number {
  if (!Number.isFinite(totalSent) || totalSent <= 0) return 0;
  const safeReceived = Math.max(0, Math.min(totalSent, totalReceived));
  const lost = totalSent - safeReceived;
  return Math.round((lost / totalSent) * 100 * 10) / 10;
}

export function evaluatePingQuality(
  latency: number | null,
  packetLoss: number
): { quality: PingQuality; qualityLabel: string; color: string } {
  if (latency === null || !Number.isFinite(latency) || packetLoss >= 40) {
    return {
      quality: 'offline',
      qualityLabel: 'غير متاح / فقد حزم مرتفع',
      color: '#ef4444',
    };
  }

  if (latency < 45 && packetLoss === 0) {
    return {
      quality: 'excellent',
      qualityLabel: 'ممتاز جداً',
      color: '#10b981',
    };
  }

  if (latency < 110 && packetLoss < 3) {
    return {
      quality: 'good',
      qualityLabel: 'جيد جداً',
      color: '#06b6d4',
    };
  }

  if (latency < 160 && packetLoss < 6) {
    return {
      quality: 'fair',
      qualityLabel: 'مقبول',
      color: '#f59e0b',
    };
  }

  return {
    quality: 'poor',
    qualityLabel: 'تأخير مرتفع',
    color: '#f97316',
  };
}

export function summarizePingStats(target: PingTarget, samples: PingSample[]): PingStats {
  const totalSent = samples.length;
  const validLatencies = samples
    .filter((s) => s.success && s.latency !== null && Number.isFinite(s.latency))
    .map((s) => s.latency as number);

  const totalReceived = validLatencies.length;
  const currentLatency = samples.length > 0 ? samples[samples.length - 1].latency : null;
  const packetLoss = calculatePacketLoss(totalSent, totalReceived);
  const jitter = calculateJitter(validLatencies);

  let avgLatency: number | null = null;
  let minLatency: number | null = null;
  let maxLatency: number | null = null;

  if (validLatencies.length > 0) {
    const sum = validLatencies.reduce((acc, v) => acc + v, 0);
    avgLatency = Math.round((sum / validLatencies.length) * 10) / 10;
    minLatency = Math.min(...validLatencies);
    maxLatency = Math.max(...validLatencies);
  }

  const qualityEval =
    totalSent === 0
      ? { quality: 'offline' as PingQuality, qualityLabel: 'بانتظار الفحص', color: '#64748b' }
      : evaluatePingQuality(currentLatency, packetLoss);

  return {
    targetId: target.id,
    targetName: target.name,
    targetHost: target.host,
    targetIp: target.ip,
    port: target.port,
    category: target.category,
    region: target.region,
    provider: target.provider,
    currentLatency,
    avgLatency,
    minLatency,
    maxLatency,
    jitter,
    packetLoss,
    totalSent,
    totalReceived,
    history: validLatencies.slice(-25),
    quality: qualityEval.quality,
    qualityLabel: qualityEval.qualityLabel,
    color: qualityEval.color,
  };
}

// ============================================================================
// Demo Latency Simulator (Strictly used ONLY when mode === 'demo')
// ============================================================================

function generateDemoLatency(targetId: string): number {
  const jitter = (Math.random() - 0.48) * 2;
  switch (targetId) {
    case 'gateway':
      return Math.max(1, Math.round((1.8 + jitter * 0.8) * 10) / 10);
    case 'me_bahrain_aws':
      return Math.max(30, Math.round((44 + jitter * 5) * 10) / 10);
    case 'dns_cloudflare':
      return Math.max(25, Math.round((38 + jitter * 4) * 10) / 10);
    case 'dns_google':
      return Math.max(35, Math.round((48 + jitter * 5) * 10) / 10);
    case 'dns_quad9':
      return Math.max(45, Math.round((62 + jitter * 6) * 10) / 10);
    case 'eu_frankfurt_aws':
    case 'eu_frankfurt_azure':
    case 'eu_frankfurt_gcp':
      return Math.max(70, Math.round((86 + jitter * 7) * 10) / 10);
    case 'eu_paris_aws':
    case 'eu_paris_gcp':
      return Math.max(78, Math.round((95 + jitter * 8) * 10) / 10);
    case 'eu_amsterdam_azure':
    case 'eu_amsterdam_gcp':
      return Math.max(75, Math.round((92 + jitter * 7) * 10) / 10);
    case 'eu_london_aws':
    case 'eu_london_azure':
      return Math.max(82, Math.round((102 + jitter * 8) * 10) / 10);
    case 'eu_madrid_aws':
      return Math.max(85, Math.round((106 + jitter * 9) * 10) / 10);
    case 'eu_stockholm_aws':
      return Math.max(92, Math.round((112 + jitter * 9) * 10) / 10);
    case 'eu_ireland_aws':
      return Math.max(90, Math.round((110 + jitter * 9) * 10) / 10);
    default:
      return Math.max(40, Math.round((75 + jitter * 10) * 10) / 10);
  }
}

function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new Error('ABORTED'));
  }
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('ABORTED'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

// ============================================================================
// Unified Real TCP Ping Probe (`HuaweiNet.tcpPing` on Android, `/api-ping` on Web)
// ============================================================================

export type PingTargetInput =
  | PingTarget
  | { id?: string; host: string; port?: number };

export async function pingTarget(
  target: PingTargetInput,
  signal?: AbortSignal
): Promise<PingProbeResult> {
  if (signal?.aborted) {
    return { ok: false, latencyMs: null, error: 'ABORTED' };
  }

  const { mode, routerHost } = connectionStore.getSnapshot();
  const isGateway = target.id === 'gateway';
  const host = isGateway ? (routerHost || target.host || '192.168.8.1') : target.host;
  const port = target.port ?? (isGateway ? 80 : 443);

  // Strictly Demo-only simulation
  if (mode === 'demo') {
    try {
      await abortableDelay(45 + Math.random() * 45, signal);
    } catch {
      return { ok: false, latencyMs: null, error: 'ABORTED' };
    }
    return {
      ok: true,
      latencyMs: generateDemoLatency(target.id || host),
      simulated: true,
    };
  }

  // Android Native Capacitor TCP SYN-ACK probe
  if (isNativeAndroid()) {
    try {
      const res = await HuaweiNet.tcpPing({
        host,
        port,
        timeoutMs: 3000,
      });
      if (signal?.aborted) {
        return { ok: false, latencyMs: null, error: 'ABORTED' };
      }
      if (res && res.ok && typeof res.latencyMs === 'number' && Number.isFinite(res.latencyMs)) {
        return {
          ok: true,
          latencyMs: Math.round(res.latencyMs * 10) / 10,
        };
      }
      return {
        ok: false,
        latencyMs: null,
        error: res?.error || 'TIMEOUT',
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: null,
        error: err instanceof Error ? err.message : 'NATIVE_TCP_ERROR',
      };
    }
  }

  // Web TCP SYN-ACK probe via `server/tcpPingMiddleware.ts` (`/api-ping`)
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 3500);
  const onCallerAbort = () => controller.abort();
  signal?.addEventListener('abort', onCallerAbort, { once: true });

  try {
    const url = `/api-ping?host=${encodeURIComponent(host)}&port=${port}&timeout=3000&_t=${Date.now()}`;
    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        latencyMs: null,
        error: 'PING_BACKEND_UNAVAILABLE',
      };
    }

    const data = (await res.json()) as {
      ok?: boolean;
      latencyMs?: number | null;
      error?: string;
    };

    if (res.ok && data?.ok && typeof data.latencyMs === 'number' && Number.isFinite(data.latencyMs)) {
      return {
        ok: true,
        latencyMs: Math.round(data.latencyMs * 10) / 10,
      };
    }

    return {
      ok: false,
      latencyMs: null,
      error: data?.error || `HTTP_${res.status}`,
    };
  } catch {
    return {
      ok: false,
      latencyMs: null,
      error: signal?.aborted ? 'ABORTED' : 'TIMEOUT',
    };
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onCallerAbort);
  }
}

// ============================================================================
// Network Quality Assessment (Honest — Never Fakes A+ Without Valid Samples)
// ============================================================================

function isPingStatsArray(input: PingSample[] | PingStats[]): input is PingStats[] {
  return input.length > 0 && 'targetId' in input[0];
}

export function assessNetworkQuality(
  samples: PingSample[] | PingStats[],
  downloadMbps: number = 0
): NetworkQualityAssessment {
  const validLatencies: number[] = [];
  let totalSent = 0;
  let totalReceived = 0;

  if (isPingStatsArray(samples)) {
    for (const stat of samples) {
      if (stat.category === 'gateway') continue; // Evaluate internet quality, not local LAN hop
      totalSent += stat.totalSent;
      totalReceived += stat.totalReceived;
      if (stat.history.length > 0) {
        validLatencies.push(...stat.history);
      } else if (stat.avgLatency !== null) {
        validLatencies.push(stat.avgLatency);
      }
    }
    // Fall back to all stats if only gateway was probed
    if (totalSent === 0) {
      for (const stat of samples) {
        totalSent += stat.totalSent;
        totalReceived += stat.totalReceived;
        if (stat.history.length > 0) {
          validLatencies.push(...stat.history);
        } else if (stat.avgLatency !== null) {
          validLatencies.push(stat.avgLatency);
        }
      }
    }
  } else {
    totalSent = samples.length;
    for (const s of samples) {
      if (s.success && s.latency !== null && Number.isFinite(s.latency)) {
        totalReceived++;
        validLatencies.push(s.latency);
      }
    }
  }

  // No valid samples yet -> NEVER fake A+
  if (validLatencies.length === 0) {
    return {
      grade: '—',
      score: null,
      label: 'بانتظار الفحص',
      color: '#64748b',
      title: 'بانتظار الفحص',
      description:
        totalSent > 0
          ? 'لم تنجح أي حزمة فحص حتى الآن. تحقق من الاتصال بالإنترنت وأعد المحاولة.'
          : 'ابدأ فحص البنج لعرض تقييم دقيق لجودة الاتصال.',
      gamingStatus: { label: 'غير محدد', ok: false, desc: 'لا توجد قياسات صالحة' },
      streamingStatus: { label: 'غير محدد', ok: false, desc: 'لا توجد قياسات صالحة' },
      voiceStatus: { label: 'غير محدد', ok: false, desc: 'لا توجد قياسات صالحة' },
      browsingStatus: { label: 'غير محدد', ok: false, desc: 'لا توجد قياسات صالحة' },
    };
  }

  const avgPing =
    Math.round((validLatencies.reduce((acc, v) => acc + v, 0) / validLatencies.length) * 10) / 10;
  const jitter = calculateJitter(validLatencies);
  const packetLoss = calculatePacketLoss(totalSent, totalReceived);

  let score = 100;
  if (avgPing > 180) score -= 42;
  else if (avgPing > 130) score -= 28;
  else if (avgPing > 90) score -= 16;
  else if (avgPing > 50) score -= 7;

  if (jitter > 30) score -= 25;
  else if (jitter > 15) score -= 15;
  else if (jitter > 6) score -= 7;

  score -= Math.min(45, packetLoss * 12);
  score = Math.max(0, Math.min(100, Math.round(score)));

  let grade: NetworkQualityAssessment['grade'] = 'F';
  let label = 'اتصال غير مستقر';
  let color = '#ef4444';
  let description = 'فقدان حزم مرتفع أو تأخير كبير يؤثر على الأداء.';

  if (score >= 90) {
    grade = 'A+';
    label = 'ممتاز وفائق الثبات';
    color = '#10b981';
    description = 'زمن استجابة منخفض جداً وثبات ممتاز بدون فقدان حزم.';
  } else if (score >= 78) {
    grade = 'A';
    label = 'ممتاز ومستقر';
    color = '#22c55e';
    description = 'أداء قوي ومستقر مناسب للألعاب التنافسية والبث العالي.';
  } else if (score >= 65) {
    grade = 'B';
    label = 'جيد جداً';
    color = '#06b6d4';
    description = 'مناسب للألعاب الأوروبية والمكالمات المرئية والبث دون تقطيع.';
  } else if (score >= 50) {
    grade = 'C';
    label = 'مقبول';
    color = '#eab308';
    description = 'مناسب للتصفح والبث، مع تأخير ملحوظ أحياناً في الألعاب السريعة.';
  } else if (score >= 30) {
    grade = 'D';
    label = 'ضعيف التذبذب';
    color = '#f97316';
    description = 'تذبذب واضح في الاستجابة؛ يُنصح بفحص تردد الراوتر أو توجيه الهوائي.';
  }

  return {
    grade,
    score,
    label,
    color,
    title: label,
    description,
    gamingStatus: {
      label:
        avgPing < 60 && jitter < 10 && packetLoss === 0
          ? 'ممتاز للألعاب التنافسية'
          : avgPing < 120 && packetLoss < 2
            ? 'جيد للألعاب الأوروبية'
            : 'تأخير مرتفع للألعاب',
      ok: avgPing < 120 && packetLoss < 2,
      desc: `Ping: ${avgPing}ms | Jitter: ${jitter}ms`,
    },
    streamingStatus: {
      label:
        downloadMbps > 35
          ? 'بث 4K UHD مستقر'
          : downloadMbps > 12
            ? 'بث Full HD 1080p'
            : downloadMbps > 0
              ? 'بث قياسي SD'
              : packetLoss < 2
                ? 'مستقر للبث'
                : 'قد يحدث تقطيع',
      ok: downloadMbps > 0 ? downloadMbps >= 12 : packetLoss < 2 && avgPing < 150,
      desc: downloadMbps > 0 ? `${downloadMbps} Mbps` : `Packet Loss: ${packetLoss}%`,
    },
    voiceStatus: {
      label: jitter < 18 && packetLoss < 1 ? 'مكالمات صوت وفيديو نقية' : 'احتمال تقطيع بالصوت',
      ok: jitter < 20 && packetLoss < 2,
      desc: `Jitter: ${jitter}ms | Loss: ${packetLoss}%`,
    },
    browsingStatus: {
      label: avgPing < 150 && packetLoss < 5 ? 'تصفح سريع ومستقر' : 'تصفح بطيء نسبياً',
      ok: avgPing < 150 && packetLoss < 5,
      desc: `متوسط الاستجابة ${avgPing}ms`,
    },
  };
}

// ============================================================================
// Honest Speed Test Engine (Real Cloudflare Probes in Live, Clearly Marked in Demo)
// ============================================================================

export async function executeSpeedTest(
  onProgress: (state: SpeedTestState) => void,
  signal?: AbortSignal
): Promise<SpeedTestState> {
  const isDemo = connectionStore.getSnapshot().mode === 'demo';
  const state: SpeedTestState = {
    ok: false,
    isDemo,
    stage: 'idle',
    progress: 0,
    ping: null,
    jitter: 0,
    downloadSpeed: 0,
    uploadSpeed: 0,
    instantSpeed: 0,
    peakDownload: 0,
    peakUpload: 0,
    bytesDownloaded: 0,
    bytesUploaded: 0,
    elapsedTime: 0,
  };

  const emit = () => onProgress({ ...state });

  try {
    // Stage 1: Real TCP Ping & Jitter (0% -> 15%)
    state.stage = 'ping';
    emit();

    const pingTargetSpec: PingTargetInput = {
      id: 'dns_cloudflare',
      host: '1.1.1.1',
      port: 443,
    };
    const pingSamples: number[] = [];

    for (let i = 0; i < 4; i++) {
      if (signal?.aborted) throw new Error('ABORTED');
      const probe = await pingTarget(pingTargetSpec, signal);
      if (probe.ok && probe.latencyMs !== null) {
        pingSamples.push(probe.latencyMs);
        state.ping =
          Math.round((pingSamples.reduce((a, b) => a + b, 0) / pingSamples.length) * 10) / 10;
        state.jitter = calculateJitter(pingSamples);
      }
      state.progress = Math.round(((i + 1) / 4) * 15);
      emit();
      await abortableDelay(isDemo ? 150 : 200, signal);
    }

    if (!isDemo && pingSamples.length === 0) {
      state.stage = 'error';
      state.ok = false;
      state.error = 'تعذر الوصول إلى خادم الفحص (1.1.1.1). تحقق من اتصال الإنترنت.';
      emit();
      return { ...state };
    }

    // Stage 2: Download Test (15% -> 60%)
    state.stage = 'download';
    emit();

    const dlStart = performance.now();
    const dlDurationMs = isDemo ? 4500 : 7000;
    const dlSamples: number[] = [];
    let dlBytes = 0;

    if (isDemo) {
      const targetDl = 68 + (Math.random() - 0.5) * 16; // Realistic B525 4G+ CA demo speed
      while (performance.now() - dlStart < dlDurationMs) {
        if (signal?.aborted) throw new Error('ABORTED');
        const elapsedSec = (performance.now() - dlStart) / 1000;
        state.elapsedTime = Math.round(elapsedSec);
        const ramp = Math.min(1, elapsedSec / 1.8);
        const wave = Math.sin(elapsedSec * 2.5) * 5 + (Math.random() - 0.5) * 4;
        const mbps = Math.max(8, Math.round((targetDl * ramp + wave) * 10) / 10);
        dlBytes += Math.round(((mbps * 1_000_000) / 8) * 0.14);
        dlSamples.push(mbps);
        state.instantSpeed = mbps;
        state.peakDownload = Math.max(state.peakDownload, mbps);
        state.bytesDownloaded = dlBytes;
        state.downloadSpeed =
          Math.round((dlSamples.reduce((a, b) => a + b, 0) / dlSamples.length) * 10) / 10;
        state.progress = Math.min(60, Math.round(15 + ((performance.now() - dlStart) / dlDurationMs) * 45));
        emit();
        await abortableDelay(140, signal);
      }
    } else {
      // Progressive bounded chunk sizes (256KB -> 512KB -> 1MB -> 2MB) safe for Android WebView
      const chunkLadder = [262_144, 524_288, 1_048_576, 2_097_152];
      let stepIdx = 0;
      let consecutiveDlErrors = 0;

      while (performance.now() - dlStart < dlDurationMs) {
        if (signal?.aborted) throw new Error('ABORTED');
        const chunkBytes = chunkLadder[Math.min(stepIdx, chunkLadder.length - 1)];
        const reqCtrl = new AbortController();
        const reqTimer = setTimeout(() => reqCtrl.abort(), 5000);
        const onOuterAbort = () => reqCtrl.abort();
        signal?.addEventListener('abort', onOuterAbort, { once: true });

        try {
          const t0 = performance.now();
          const res = await fetch(
            `https://speed.cloudflare.com/__down?bytes=${chunkBytes}&_t=${Date.now()}_${stepIdx}`,
            {
              method: 'GET',
              cache: 'no-store',
              signal: reqCtrl.signal,
            }
          );
          if (!res.ok) {
            throw new Error(`HTTP_${res.status}`);
          }
          const buf = await res.arrayBuffer();
          const dtSec = Math.max(0.005, (performance.now() - t0) / 1000);
          const measuredBytes = buf.byteLength;
          if (measuredBytes <= 0) {
            throw new Error('EMPTY_BODY');
          }

          consecutiveDlErrors = 0;
          dlBytes += measuredBytes;
          const mbps = Math.round(((measuredBytes * 8) / (dtSec * 1_000_000)) * 10) / 10;
          dlSamples.push(mbps);
          state.instantSpeed = mbps;
          state.peakDownload = Math.max(state.peakDownload, mbps);
          state.bytesDownloaded = dlBytes;
          state.downloadSpeed =
            Math.round((dlSamples.reduce((a, b) => a + b, 0) / dlSamples.length) * 10) / 10;
          state.elapsedTime = Math.round((performance.now() - dlStart) / 1000);
          state.progress = Math.min(60, Math.round(15 + ((performance.now() - dlStart) / dlDurationMs) * 45));
          emit();

          if (dtSec < 0.7 && stepIdx < chunkLadder.length - 1) {
            stepIdx++;
          }
        } catch {
          if (signal?.aborted) throw new Error('ABORTED');
          consecutiveDlErrors++;
          if (consecutiveDlErrors >= 2) {
            break;
          }
        } finally {
          clearTimeout(reqTimer);
          signal?.removeEventListener('abort', onOuterAbort);
        }
      }

      if (dlSamples.length === 0) {
        state.stage = 'error';
        state.ok = false;
        state.instantSpeed = 0;
        state.error =
          'تعذر قياس سرعة التحميل من Cloudflare (قد يكون الخادم محجوباً أو محظوراً بـ CORS أو الاتصال مقطوعاً).';
        emit();
        return { ...state };
      }
    }

    // Stage 3: Upload Test (60% -> 98%)
    state.stage = 'upload';
    state.instantSpeed = 0;
    emit();

    const ulStart = performance.now();
    const ulDurationMs = isDemo ? 4000 : 6000;
    const ulSamples: number[] = [];
    let ulBytes = 0;

    if (isDemo) {
      const targetUl = 24 + (Math.random() - 0.5) * 8;
      while (performance.now() - ulStart < ulDurationMs) {
        if (signal?.aborted) throw new Error('ABORTED');
        const elapsedSec = (performance.now() - ulStart) / 1000;
        state.elapsedTime = Math.round(elapsedSec);
        const ramp = Math.min(1, elapsedSec / 1.6);
        const wave = Math.sin(elapsedSec * 3) * 2.5 + (Math.random() - 0.5) * 2;
        const mbps = Math.max(4, Math.round((targetUl * ramp + wave) * 10) / 10);
        ulBytes += Math.round(((mbps * 1_000_000) / 8) * 0.14);
        ulSamples.push(mbps);
        state.instantSpeed = mbps;
        state.peakUpload = Math.max(state.peakUpload, mbps);
        state.bytesUploaded = ulBytes;
        state.uploadSpeed =
          Math.round((ulSamples.reduce((a, b) => a + b, 0) / ulSamples.length) * 10) / 10;
        state.progress = Math.min(98, Math.round(60 + ((performance.now() - ulStart) / ulDurationMs) * 38));
        emit();
        await abortableDelay(140, signal);
      }
    } else {
      // Safe bounded Blob sizes (128KB -> 256KB) so Android WebView never stalls
      const uploadSizes = [131_072, 262_144];
      let sizeIdx = 0;
      let consecutiveUlErrors = 0;

      while (performance.now() - ulStart < ulDurationMs) {
        if (signal?.aborted) throw new Error('ABORTED');
        const size = uploadSizes[Math.min(sizeIdx, uploadSizes.length - 1)];
        const payload = new Blob([new Uint8Array(size)], { type: 'application/octet-stream' });

        const reqCtrl = new AbortController();
        const reqTimer = setTimeout(() => reqCtrl.abort(), 5000);
        const onOuterAbort = () => reqCtrl.abort();
        signal?.addEventListener('abort', onOuterAbort, { once: true });

        try {
          const t0 = performance.now();
          const res = await fetch(`https://speed.cloudflare.com/__up?_t=${Date.now()}_${sizeIdx}`, {
            method: 'POST',
            body: payload,
            cache: 'no-store',
            signal: reqCtrl.signal,
          });
          if (!res.ok) {
            throw new Error(`HTTP_${res.status}`);
          }
          const dtSec = Math.max(0.005, (performance.now() - t0) / 1000);

          consecutiveUlErrors = 0;
          ulBytes += size;
          const mbps = Math.round(((size * 8) / (dtSec * 1_000_000)) * 10) / 10;
          ulSamples.push(mbps);
          state.instantSpeed = mbps;
          state.peakUpload = Math.max(state.peakUpload, mbps);
          state.bytesUploaded = ulBytes;
          state.uploadSpeed =
            Math.round((ulSamples.reduce((a, b) => a + b, 0) / ulSamples.length) * 10) / 10;
          state.elapsedTime = Math.round((performance.now() - ulStart) / 1000);
          state.progress = Math.min(98, Math.round(60 + ((performance.now() - ulStart) / ulDurationMs) * 38));
          emit();

          if (dtSec < 0.6 && sizeIdx < uploadSizes.length - 1) {
            sizeIdx++;
          }
        } catch {
          if (signal?.aborted) throw new Error('ABORTED');
          consecutiveUlErrors++;
          if (consecutiveUlErrors >= 2) {
            break;
          }
        } finally {
          clearTimeout(reqTimer);
          signal?.removeEventListener('abort', onOuterAbort);
        }
      }

      if (ulSamples.length === 0) {
        state.stage = 'error';
        state.ok = false;
        state.instantSpeed = 0;
        state.error =
          'تم قياس التحميل بنجاح لكن تعذر قياس سرعة الرفع (قد يمنع المتصفح أو الشبكة طلبات الرفع إلى Cloudflare).';
        emit();
        return { ...state };
      }
    }

    state.stage = 'completed';
    state.ok = true;
    state.progress = 100;
    state.instantSpeed = 0;
    emit();
    return { ...state };
  } catch (err) {
    const aborted = err instanceof Error && err.message === 'ABORTED';
    state.stage = aborted ? 'idle' : 'error';
    state.ok = false;
    state.instantSpeed = 0;
    state.error = aborted ? 'تم إلغاء الفحص' : 'حدث خطأ أثناء فحص سرعة الاتصال';
    emit();
    return { ...state };
  }
}
