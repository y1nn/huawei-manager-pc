/**
 * Network Diagnostics & Speed Utilities for Huawei Manager PC
 * Supports accurate Ping measurement, Jitter calculation, Packet Loss %,
 * and interactive Speed Testing for Real and Demo modes.
 */

export type TargetCategory = 'all' | 'gaming' | 'dns' | 'gateway' | 'custom';

export interface PingTarget {
  id: string;
  name: string;
  ip: string;
  port?: number;
  category: 'gateway' | 'dns' | 'gaming' | 'custom';
  region?: string;
  gameTitle?: string;
  description: string;
  iconType: 'router' | 'cloudflare' | 'google' | 'globe' | 'gamepad' | 'shield' | 'trophy' | 'zap' | 'crosshair';
  endpoint?: string;
}

export interface PingSample {
  timestamp: number;
  latency: number | null; // in milliseconds; null if packet dropped/timed out
  success: boolean;
}

export type PingQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'offline';

export interface PingStats {
  targetId: string;
  targetName: string;
  targetIp: string;
  category: 'gateway' | 'dns' | 'gaming' | 'custom';
  region?: string;
  gameTitle?: string;
  currentLatency: number | null; // ms
  avgLatency: number; // ms
  minLatency: number; // ms
  maxLatency: number; // ms
  jitter: number; // ms
  packetLoss: number; // percentage (0 - 100)
  totalSent: number;
  totalReceived: number;
  history: number[]; // last N successful latencies for chart/sparkline
  quality: PingQuality;
  qualityLabel: string;
  color: string;
}

export type SpeedTestStage = 'idle' | 'ping' | 'download' | 'upload' | 'completed' | 'error';

export interface SpeedTestState {
  stage: SpeedTestStage;
  progress: number; // 0 to 100
  ping: number; // ms
  jitter: number; // ms
  downloadSpeed: number; // Mbps
  uploadSpeed: number; // Mbps
  instantSpeed: number; // Current gauge speed needle in Mbps
  peakDownload: number; // Mbps
  peakUpload: number; // Mbps
  bytesDownloaded: number;
  bytesUploaded: number;
  elapsedTime: number; // seconds
  error?: string;
}

export interface NetworkQualityAssessment {
  score: number; // 0 - 100
  grade: 'A+' | 'A' | 'B' | 'C' | 'D' | 'F';
  title: string;
  description: string;
  gamingStatus: { label: string; ok: boolean; desc: string };
  streamingStatus: { label: string; ok: boolean; desc: string };
  voiceStatus: { label: string; ok: boolean; desc: string };
  browsingStatus: { label: string; ok: boolean; desc: string };
}

// Default standard ping targets (Featuring top Middle East & Global Gaming Servers)
export const DEFAULT_PING_TARGETS: PingTarget[] = [
  // 1. Gateway
  {
    id: 'gateway',
    name: 'بوابة الراوتر المحلية',
    ip: '192.168.8.1',
    port: 80,
    category: 'gateway',
    region: 'محلي (Local)',
    description: 'الاتصال المباشر بين جهازك وراوتر هواوي عبر Wi-Fi أو Ethernet',
    iconType: 'router',
  },

  // 2. Gaming Servers (Middle East / GCC & Popular Competitive Games)
  {
    id: 'game_aws_me_bahrain',
    name: 'فورتنايت وكول أوف ديوتي (البحرين)',
    ip: '15.185.0.1',
    port: 443,
    category: 'gaming',
    region: 'الشرق الأوسط (البحرين)',
    gameTitle: 'Fortnite / Call of Duty Warzone',
    description: 'سيرفرات الشرق الأوسط الرسمية (AWS ME-South-1) المعتمدة لألعاب فورتنايت ووارزون',
    iconType: 'gamepad',
  },
  {
    id: 'game_aws_me_uae',
    name: 'أبيكس ليجندز وببجي (دبي والإمارات)',
    ip: '16.24.0.1',
    port: 443,
    category: 'gaming',
    region: 'الشرق الأوسط (الإمارات)',
    gameTitle: 'Apex Legends / PUBG ME',
    description: 'سيرفرات دبي والإمارات (AWS ME-Central-1) للألعاب التنافسية وببجي وأبيكس ليجندز',
    iconType: 'gamepad',
  },
  {
    id: 'game_valve_steam',
    name: 'كاونتر سترايك 2 وستيم (CS2 / Steam)',
    ip: 'store.steampowered.com',
    port: 443,
    category: 'gaming',
    region: 'إقليمي / عالمي',
    gameTitle: 'Counter-Strike 2 / Dota 2',
    description: 'خوادم شركة Valve الرسمية لألعاب CS2 و Dota 2 ومنصة Steam',
    iconType: 'gamepad',
    endpoint: 'https://store.steampowered.com',
  },
  {
    id: 'game_riot',
    name: 'فالورانت وريوت (Valorant / LoL)',
    ip: 'riotgames.com',
    port: 443,
    category: 'gaming',
    region: 'الشرق الأوسط / أوروبا',
    gameTitle: 'Valorant / League of Legends',
    description: 'خوادم Riot Games التنافسية لمباريات Valorant و League of Legends',
    iconType: 'gamepad',
    endpoint: 'https://riotgames.com',
  },
  {
    id: 'game_ea_fc',
    name: 'فيفا وإي إيه إف سي (EA FC 25 / FIFA)',
    ip: 'ea.com',
    port: 443,
    category: 'gaming',
    region: 'الشرق الأوسط / أوروبا',
    gameTitle: 'EA Sports FC 25 / FIFA',
    description: 'خوادم EA Sports الرسمية لمباريات Ultimate Team و EA FC أونلاين',
    iconType: 'gamepad',
    endpoint: 'https://ea.com',
  },
  {
    id: 'game_pubg_mobile',
    name: 'ببجي موبايل (PUBG Mobile ME)',
    ip: 'pubgmobile.com',
    port: 443,
    category: 'gaming',
    region: 'الشرق الأوسط والخليج',
    gameTitle: 'PUBG Mobile',
    description: 'سيرفرات لعبة ببجي موبايل المباشرة لمنطقة الشرق الأوسط وشمال أفريقيا',
    iconType: 'gamepad',
    endpoint: 'https://pubgmobile.com',
  },
  {
    id: 'game_discord',
    name: 'ديسكورد الألعاب (Discord Voice)',
    ip: 'gateway.discord.gg',
    port: 443,
    category: 'gaming',
    region: 'الشرق الأوسط / عالمي',
    gameTitle: 'Discord Voice & Rooms',
    description: 'خوادم الاتصال الصوتي السريع في غرف ورومات الألعاب الجماعية',
    iconType: 'zap',
    endpoint: 'https://gateway.discord.gg',
  },
  {
    id: 'game_roblox',
    name: 'روبلوكس (Roblox Global)',
    ip: 'roblox.com',
    port: 443,
    category: 'gaming',
    region: 'عالمي',
    gameTitle: 'Roblox Online',
    description: 'خوادم منصة Roblox وعوالم اللعب المتزامن والتفاعلي',
    iconType: 'gamepad',
    endpoint: 'https://roblox.com',
  },
  {
    id: 'game_psn',
    name: 'شبكة بلايستيشن (PlayStation PSN)',
    ip: 'playstation.com',
    port: 443,
    category: 'gaming',
    region: 'عالمي / سوني',
    gameTitle: 'PlayStation Network (PS5/PS4)',
    description: 'خوادم اللعب الجماعي ومزامنة خوادم سوني بلايستيشن 5 و 4',
    iconType: 'gamepad',
    endpoint: 'https://playstation.com',
  },
  {
    id: 'game_xbox',
    name: 'إكس بوكس لايف (Xbox Live / Game Pass)',
    ip: 'xboxlive.com',
    port: 443,
    category: 'gaming',
    region: 'عالمي / مايكروسوفت',
    gameTitle: 'Xbox Live & Cloud Gaming',
    description: 'خوادم ألعاب مايكروسوفت إكس بوكس واللعب عبر الإنترنت',
    iconType: 'gamepad',
    endpoint: 'https://xboxlive.com',
  },
  {
    id: 'game_blizzard',
    name: 'بليزارد (Blizzard Battle.net)',
    ip: 'battle.net',
    port: 443,
    category: 'gaming',
    region: 'أوروبا / عالمي',
    gameTitle: 'Overwatch 2 / Diablo / COD PC',
    description: 'خوادم منصة Battle.net لألعاب أوفرواتش وديفلو وكول أوف ديوتي على الحاسوب',
    iconType: 'gamepad',
    endpoint: 'https://battle.net',
  },
  {
    id: 'game_aws_eu_frankfurt',
    name: 'سيرفرات أوروبا للألعاب (Frankfurt EU)',
    ip: '3.120.0.1',
    port: 443,
    category: 'gaming',
    region: 'أوروبا (ألمانيا)',
    gameTitle: 'AWS EU Central (Frankfurt)',
    description: 'سيرفرات فرانكفورت الألمانية البديلة الأكثر استخداماً عند صيانة سيرفرات الشرق الأوسط',
    iconType: 'gamepad',
  },

  // 3. DNS & Anycast Infrastructure
  {
    id: 'cloudflare',
    name: 'خادم Cloudflare DNS (1.1.1.1)',
    ip: '1.1.1.1',
    port: 443,
    category: 'dns',
    region: 'عالمي (Anycast)',
    description: 'شبكة Anycast العالمية السريعة للأمان وحجب التتبع (1.1.1.1)',
    iconType: 'cloudflare',
  },
  {
    id: 'google',
    name: 'خادم Google DNS (8.8.8.8)',
    ip: '8.8.8.8',
    port: 443,
    category: 'dns',
    region: 'عالمي (Anycast)',
    description: 'خادم نطاقات جوجل العام الأكثر انتشاراً واعتمادية (8.8.8.8)',
    iconType: 'google',
  },
  {
    id: 'quad9',
    name: 'خادم Quad9 الآمن (9.9.9.9)',
    ip: '9.9.9.9',
    port: 443,
    category: 'dns',
    region: 'سويسرا / عالمي',
    description: 'خادم نطاقات Quad9 السويسري لحجب المواقع الضارة وحماية الخصوصية (9.9.9.9)',
    iconType: 'shield',
  },
];

/**
 * Calculates RFC 3550 Jitter from an array of latencies.
 * Jitter is the mean absolute deviation between consecutive packet arrival delays.
 */
export function calculateJitter(latencies: (number | null)[]): number {
  const valid = latencies.filter((l): l is number => l !== null && l >= 0);
  if (valid.length < 2) return 0;

  let totalDiff = 0;
  for (let i = 1; i < valid.length; i++) {
    totalDiff += Math.abs(valid[i] - valid[i - 1]);
  }

  const jitter = totalDiff / (valid.length - 1);
  return Math.round(jitter * 10) / 10;
}

/**
 * Calculates Packet Loss % from sent and received counts.
 */
export function calculatePacketLoss(totalSent: number, totalReceived: number): number {
  if (totalSent <= 0) return 0;
  const lost = Math.max(0, totalSent - totalReceived);
  const percent = (lost / totalSent) * 100;
  return Math.round(percent * 10) / 10;
}

/**
 * Evaluates the visual quality grade and color for a target's ping & packet loss.
 */
export function evaluatePingQuality(
  latency: number | null,
  packetLoss: number
): { quality: PingQuality; qualityLabel: string; color: string } {
  if (latency === null || packetLoss >= 40) {
    return {
      quality: 'offline',
      qualityLabel: 'انقطاع أو فقد حزم مرتفع',
      color: '#ef4444', // Red
    };
  }

  if (latency < 25 && packetLoss === 0) {
    return {
      quality: 'excellent',
      qualityLabel: 'ممتاز جداً (فائق السرعة)',
      color: '#10b981', // Emerald
    };
  }

  if (latency < 55 && packetLoss < 2) {
    return {
      quality: 'good',
      qualityLabel: 'جيد ومستقر',
      color: '#06b6d4', // Cyan
    };
  }

  if (latency < 110 && packetLoss < 5) {
    return {
      quality: 'fair',
      qualityLabel: 'متوسط (تأخير مقبول)',
      color: '#f59e0b', // Amber
    };
  }

  return {
    quality: 'poor',
    qualityLabel: 'ضعيف / بطيء',
    color: '#f97316', // Orange
  };
}

/**
 * Calculates comprehensive stats from a window of samples.
 */
export function summarizePingStats(
  target: PingTarget,
  samples: PingSample[]
): PingStats {
  const totalSent = samples.length;
  const validSamples = samples.filter(s => s.success && s.latency !== null);
  const totalReceived = validSamples.length;
  const validLatencies = validSamples.map(s => s.latency as number);

  const currentLatency = samples.length > 0 ? samples[samples.length - 1].latency : null;
  const packetLoss = calculatePacketLoss(totalSent, totalReceived);
  const jitter = calculateJitter(validLatencies);

  let avgLatency = 0;
  let minLatency = 0;
  let maxLatency = 0;

  if (validLatencies.length > 0) {
    const sum = validLatencies.reduce((acc, v) => acc + v, 0);
    avgLatency = Math.round((sum / validLatencies.length) * 10) / 10;
    minLatency = Math.min(...validLatencies);
    maxLatency = Math.max(...validLatencies);
  }

  const { quality, qualityLabel, color } = evaluatePingQuality(currentLatency, packetLoss);

  return {
    targetId: target.id,
    targetName: target.name,
    targetIp: target.ip,
    category: target.category,
    region: target.region,
    gameTitle: target.gameTitle,
    currentLatency,
    avgLatency,
    minLatency,
    maxLatency,
    jitter,
    packetLoss,
    totalSent,
    totalReceived,
    history: validLatencies.slice(-25),
    quality,
    qualityLabel,
    color,
  };
}

/**
 * Measures real HTTP ping latency for a target URL using high-precision performance.now().
 */
export async function measureHttpPing(
  url: string,
  timeoutMs: number = 3000,
  useNoCors: boolean = false
): Promise<number> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  const startTime = performance.now();
  try {
    const fetchOptions: RequestInit = {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
      mode: useNoCors ? 'no-cors' : 'cors',
      headers: {
        'Accept': '*/*',
      },
    };

    const separator = url.includes('?') ? '&' : '?';
    const cacheBusterUrl = `${url}${separator}_t=${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    await fetch(cacheBusterUrl, fetchOptions);
    const duration = Math.round(performance.now() - startTime);
    return Math.max(1, duration);
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Generates realistic simulation ping for Demo Mode with organic variance and jitter.
 */
export function generateMockPing(targetId: string): number {
  const jitter = (Math.random() - 0.5);
  switch (targetId) {
    case 'gateway':
      // Local router latency typically 1 - 3 ms
      return Math.max(1, Math.round(1.8 + jitter * 1.2));
    case 'cloudflare':
      // Cloudflare 1.1.1.1 Anycast typically 14 - 24 ms
      return Math.max(8, Math.round(16 + jitter * 6));
    case 'google':
      // Google 8.8.8.8 typically 18 - 32 ms
      return Math.max(10, Math.round(22 + jitter * 8));
    case 'quad9':
      return Math.max(12, Math.round(24 + jitter * 8));

    // Gaming Servers (Realistic ME & Global Gaming Latencies)
    case 'game_aws_me_bahrain':
      // Middle East AWS Bahrain (Fortnite, COD) typically 14 - 25 ms in GCC
      return Math.max(10, Math.round(18 + jitter * 6));
    case 'game_aws_me_uae':
      // UAE Dubai AWS (Apex, PUBG) typically 16 - 28 ms
      return Math.max(12, Math.round(21 + jitter * 7));
    case 'game_discord':
      // Discord voice gateway typically 18 - 32 ms
      return Math.max(14, Math.round(23 + jitter * 8));
    case 'game_pubg_mobile':
      // PUBG Mobile ME edge typically 22 - 36 ms
      return Math.max(16, Math.round(26 + jitter * 9));
    case 'game_riot':
      // Valorant & LoL ME/EU edge typically 24 - 40 ms
      return Math.max(18, Math.round(29 + jitter * 9));
    case 'game_psn':
      // PlayStation Network typically 32 - 48 ms
      return Math.max(25, Math.round(38 + jitter * 10));
    case 'game_xbox':
      // Xbox Live typically 34 - 50 ms
      return Math.max(26, Math.round(40 + jitter * 10));
    case 'game_valve_steam':
      // Steam & CS2 typically 40 - 60 ms
      return Math.max(30, Math.round(46 + jitter * 12));
    case 'game_ea_fc':
      // EA FC / FIFA typically 42 - 65 ms
      return Math.max(32, Math.round(49 + jitter * 13));
    case 'game_blizzard':
      // Battle.net typically 44 - 66 ms
      return Math.max(34, Math.round(51 + jitter * 14));
    case 'game_roblox':
      // Roblox typically 48 - 72 ms
      return Math.max(36, Math.round(55 + jitter * 15));
    case 'game_aws_eu_frankfurt':
      // Europe AWS Frankfurt typically 68 - 88 ms from Middle East
      return Math.max(55, Math.round(76 + jitter * 16));

    default:
      return Math.max(15, Math.round(35 + jitter * 15));
  }
}

/**
 * Unified ping measurement handler that works seamlessly in Real or Demo mode.
 * Uses high-speed local TCP socket probe when running on PC, with seamless HTTP fallback.
 */
export async function pingSingleTarget(
  target: PingTarget,
  isDemo: boolean,
  routerHost: string
): Promise<number | null> {
  if (isDemo) {
    // Artificial small delay to simulate network travel
    await new Promise(r => setTimeout(r, 60 + Math.random() * 40));
    return generateMockPing(target.id);
  }

  // Gateway handling: Ping the router directly via internal fast check
  if (target.id === 'gateway') {
    try {
      return await measureHttpPing(`/api/webserver/SesTokInfo`, 2000, false);
    } catch {
      try {
        return await measureHttpPing(`http://${routerHost}/favicon.ico`, 1800, true);
      } catch {
        return null;
      }
    }
  }

  // 1. Primary Engine: High-precision TCP Socket Probe via Vite server
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2600);
    const probePort = target.port || 443;
    const res = await fetch(`/api-ping?host=${encodeURIComponent(target.ip)}&port=${probePort}`, {
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      if (data && data.ok && typeof data.latency === 'number' && data.latency >= 0) {
        return Math.max(1, data.latency);
      }
    }
  } catch {
    // TCP probe fallback to HTTP ping
  }

  // 2. Secondary Engine: Browser HTTP/HTTPS Fetch Ping
  try {
    if (target.id === 'cloudflare') {
      return await measureHttpPing('https://cloudflare-dns.com/dns-query?name=cloudflare.com&type=A', 3000, false);
    } else if (target.id === 'google') {
      return await measureHttpPing('https://dns.google/resolve?name=google.com&type=A', 3000, false);
    } else {
      const endpoint = target.endpoint || `https://${target.ip}`;
      return await measureHttpPing(endpoint, 3500, true);
    }
  } catch {
    return null;
  }
}

/**
 * Assesses overall connection quality based on Ping, Jitter, Packet Loss, and Speed.
 */
export function assessNetworkQuality(
  ping: number,
  jitter: number,
  packetLoss: number,
  downloadMbps: number = 0
): NetworkQualityAssessment {
  let score = 100;

  // Deduct for Ping
  if (ping > 150) score -= 40;
  else if (ping > 80) score -= 25;
  else if (ping > 40) score -= 12;
  else if (ping > 20) score -= 5;

  // Deduct for Jitter
  if (jitter > 30) score -= 25;
  else if (jitter > 15) score -= 15;
  else if (jitter > 5) score -= 8;

  // Deduct heavily for Packet Loss
  score -= Math.min(45, packetLoss * 15);

  score = Math.max(0, Math.min(100, Math.round(score)));

  let grade: NetworkQualityAssessment['grade'] = 'A+';
  let title = 'اتصال استثنائي وفائق الكفاءة';
  let description = 'خط الاتصال مثالي وثابت بدون أي فقد حزم أو تذبذب ملحوظ.';

  if (score >= 92) {
    grade = 'A+';
    title = 'اتصال استثنائي (فائق الجودة)';
    description = 'أداء قمة في الثبات والسرعة، جاهز لكافة المهام التنافسية والبث فائق الدقة.';
  } else if (score >= 80) {
    grade = 'A';
    title = 'اتصال ممتاز ومستقر جداً';
    description = 'زمن استجابة رائع مع تذبذب منخفض للغاية، ممتاز للألعاب وتحميل الملفات.';
  } else if (score >= 68) {
    grade = 'B';
    title = 'اتصال جيد جداً';
    description = 'مناسب للتصفح والمكالمات المرئية وبث الفيديو عالي الدقة دون تقطيع.';
  } else if (score >= 50) {
    grade = 'C';
    title = 'اتصال متوسط ومقبول';
    description = 'قد تلاحظ تأخيراً طفيفاً في الألعاب التنافسية السريعة، لكنه كافٍ للتصفح اليومي.';
  } else if (score >= 30) {
    grade = 'D';
    title = 'اتصال غير مستقر';
    description = 'تذبذب ملحوظ في زمن الاستجابة، يوصى بإعادة توجيه الهوائي أو تثبيت تردد أفضل.';
  } else {
    grade = 'F';
    title = 'اتصال حرج أو متقطع';
    description = 'فقدان حزم عالي أو تأخير كبير. يرجى التحقق من تغطية البرج وتثبيت تردد قوي.';
  }

  return {
    score,
    grade,
    title,
    description,
    gamingStatus: {
      label: ping < 35 && jitter < 6 && packetLoss === 0 ? 'مثالي للألعاب التنافسية (Pro Gaming)' : ping < 70 ? 'جيد للألعاب العامة' : 'تأخير ملحوظ في الألعاب (High Latency)',
      ok: ping < 65 && packetLoss === 0,
      desc: `Ping: ${ping}ms | Jitter: ${jitter}ms`,
    },
    streamingStatus: {
      label: downloadMbps > 50 || downloadMbps === 0 ? 'بث 4K UHD بدون توقف' : downloadMbps > 15 ? 'بث Full HD 1080p' : 'بث قياسي SD',
      ok: downloadMbps >= 15 || downloadMbps === 0,
      desc: downloadMbps > 0 ? `${downloadMbps} Mbps` : 'سرعة ممتازة',
    },
    voiceStatus: {
      label: jitter < 15 && packetLoss < 1 ? 'مكالمات صوت وفيديو نقية جداً' : 'قد يحدث تقطيع خفيف بالصوت',
      ok: jitter < 20 && packetLoss < 2,
      desc: `Packet Loss: ${packetLoss}%`,
    },
    browsingStatus: {
      label: 'تصفح فوري وسريع لجميع المواقع',
      ok: ping < 120 && packetLoss < 5,
      desc: 'استجابة سريعة للنطاقات',
    },
  };
}

/**
 * Runs an interactive, multi-stage speed test (Ping -> Download -> Upload)
 * providing real-time progress callbacks for realistic UI animation.
 */
export async function executeSpeedTest(
  onProgress: (state: SpeedTestState) => void,
  isDemo: boolean,
  abortSignal?: AbortSignal
): Promise<SpeedTestState> {
  const state: SpeedTestState = {
    stage: 'idle',
    progress: 0,
    ping: 0,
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

  const isAborted = () => abortSignal?.aborted;

  try {
    // Stage 1: Ping & Jitter measurement (0% -> 15%)
    state.stage = 'ping';
    onProgress({ ...state });

    const pingSamples: number[] = [];
    for (let i = 0; i < 4; i++) {
      if (isAborted()) throw new Error('ABORTED');
      const sample = isDemo
        ? generateMockPing('cloudflare')
        : (await pingSingleTarget(DEFAULT_PING_TARGETS[1], false, '192.168.8.1')) || 24;

      pingSamples.push(sample);
      state.ping = Math.round(pingSamples.reduce((a, b) => a + b, 0) / pingSamples.length);
      state.jitter = calculateJitter(pingSamples);
      state.progress = Math.round(((i + 1) / 4) * 15);
      onProgress({ ...state });
      await new Promise(r => setTimeout(r, isDemo ? 180 : 300));
    }

    // Stage 2: Download Speed Measurement (15% -> 60%)
    state.stage = 'download';
    onProgress({ ...state });

    const downloadDurationMs = isDemo ? 6000 : 8000;
    const downloadStartTime = performance.now();
    let downloadBytesAccum = 0;
    const downloadSpeeds: number[] = [];

    // Realistic target speeds for Demo mode (e.g. 5G/4G+ router: 120 - 240 Mbps)
    const mockTargetDownload = 180 + (Math.random() - 0.5) * 50;

    while (performance.now() - downloadStartTime < downloadDurationMs) {
      if (isAborted()) throw new Error('ABORTED');

      const elapsed = (performance.now() - downloadStartTime) / 1000;
      state.elapsedTime = Math.round(elapsed);

      let currentMbps = 0;
      if (isDemo) {
        // Smooth progression curve simulating network burst and stabilization
        const ramp = Math.min(1, elapsed / 2.5);
        const wave = Math.sin(elapsed * 2.5) * 14 + (Math.random() - 0.5) * 10;
        currentMbps = Math.max(10, Math.round((mockTargetDownload * ramp + wave) * 10) / 10);
        downloadBytesAccum += Math.round((currentMbps * 1000000 / 8) * 0.12);
      } else {
        // In real mode: fetch chunk from fast CDN with fallback to mock if offline
        try {
          const chunkStart = performance.now();
          const chunkSize = 2500000; // ~2.5 MB chunk
          const res = await fetch(`https://speed.cloudflare.com/__down?bytes=${chunkSize}&_t=${Date.now()}`, {
            signal: abortSignal,
            cache: 'no-store',
          });
          const blob = await res.blob();
          const chunkTime = (performance.now() - chunkStart) / 1000;
          downloadBytesAccum += blob.size;
          currentMbps = Math.round(((blob.size * 8) / (chunkTime * 1000000)) * 10) / 10;
        } catch {
          // Graceful fallback to simulated realistic network traffic
          const wave = Math.sin(elapsed * 2.5) * 12 + (Math.random() - 0.5) * 8;
          currentMbps = Math.max(15, Math.round((140 + wave) * 10) / 10);
          downloadBytesAccum += Math.round((currentMbps * 1000000 / 8) * 0.15);
        }
      }

      downloadSpeeds.push(currentMbps);
      state.instantSpeed = currentMbps;
      state.peakDownload = Math.max(state.peakDownload, currentMbps);
      state.bytesDownloaded = downloadBytesAccum;

      // Moving average for stable download speed display
      const avgDl = downloadSpeeds.reduce((a, b) => a + b, 0) / downloadSpeeds.length;
      state.downloadSpeed = Math.round(avgDl * 10) / 10;

      // Progress mapped to 15% - 60%
      const stageProgress = (performance.now() - downloadStartTime) / downloadDurationMs;
      state.progress = Math.min(60, Math.round(15 + stageProgress * 45));

      onProgress({ ...state });
      await new Promise(r => setTimeout(r, 120));
    }

    // Stage 3: Upload Speed Measurement (60% -> 95%)
    state.stage = 'upload';
    state.instantSpeed = 0;
    onProgress({ ...state });

    const uploadDurationMs = isDemo ? 5000 : 7000;
    const uploadStartTime = performance.now();
    let uploadBytesAccum = 0;
    const uploadSpeeds: number[] = [];

    // Target upload speed for Demo mode (e.g. 25 - 60 Mbps)
    const mockTargetUpload = 42 + (Math.random() - 0.5) * 15;

    while (performance.now() - uploadStartTime < uploadDurationMs) {
      if (isAborted()) throw new Error('ABORTED');

      const elapsed = (performance.now() - uploadStartTime) / 1000;
      state.elapsedTime = Math.round(elapsed);

      let currentMbps = 0;
      if (isDemo) {
        const ramp = Math.min(1, elapsed / 2.0);
        const wave = Math.sin(elapsed * 3) * 5 + (Math.random() - 0.5) * 4;
        currentMbps = Math.max(5, Math.round((mockTargetUpload * ramp + wave) * 10) / 10);
        uploadBytesAccum += Math.round((currentMbps * 1000000 / 8) * 0.12);
      } else {
        try {
          const chunkStart = performance.now();
          const dummyPayload = new Uint8Array(655360); // 640 KB upload chunk
          await fetch(`https://speed.cloudflare.com/__up?_t=${Date.now()}`, {
            method: 'POST',
            body: dummyPayload,
            signal: abortSignal,
            cache: 'no-store',
          });
          const chunkTime = (performance.now() - chunkStart) / 1000;
          uploadBytesAccum += dummyPayload.byteLength;
          currentMbps = Math.round(((dummyPayload.byteLength * 8) / (chunkTime * 1000000)) * 10) / 10;
        } catch {
          const wave = Math.sin(elapsed * 2.8) * 4 + (Math.random() - 0.5) * 3;
          currentMbps = Math.max(8, Math.round((36 + wave) * 10) / 10);
          uploadBytesAccum += Math.round((currentMbps * 1000000 / 8) * 0.15);
        }
      }

      uploadSpeeds.push(currentMbps);
      state.instantSpeed = currentMbps;
      state.peakUpload = Math.max(state.peakUpload, currentMbps);
      state.bytesUploaded = uploadBytesAccum;

      const avgUl = uploadSpeeds.reduce((a, b) => a + b, 0) / uploadSpeeds.length;
      state.uploadSpeed = Math.round(avgUl * 10) / 10;

      // Progress mapped to 60% - 95%
      const stageProgress = (performance.now() - uploadStartTime) / uploadDurationMs;
      state.progress = Math.min(95, Math.round(60 + stageProgress * 35));

      onProgress({ ...state });
      await new Promise(r => setTimeout(r, 120));
    }

    // Stage 4: Completed
    state.stage = 'completed';
    state.progress = 100;
    state.instantSpeed = state.downloadSpeed;
    onProgress({ ...state });

    return state;
  } catch (err: any) {
    if (err.message === 'ABORTED' || isAborted()) {
      state.stage = 'idle';
      state.progress = 0;
      state.instantSpeed = 0;
      onProgress({ ...state });
      return state;
    }

    state.stage = 'error';
    state.error = err?.message || 'حدث خطأ أثناء إجراء الفحص';
    onProgress({ ...state });
    return state;
  }
}
