import type { SignalQuality } from '../api/types';

export type SignalType =
  | 'rsrp'
  | 'rsrq'
  | 'sinr'
  | 'rssi'
  | 'rscp'
  | 'ecio'
  | 'nrRsrp'
  | 'nrRsrq'
  | 'nrSinr';

export type ExtendedSignalQuality = SignalQuality | 'unknown';

export interface SignalQualityOutput {
  quality: ExtendedSignalQuality;
  percent: number;
  color: string;
  label: string;
  valid: boolean;
}

export const QUALITY_COLORS: Record<ExtendedSignalQuality, string> = {
  excellent: '#10b981', // Emerald 500
  good: '#22c55e',      // Green 500
  fair: '#eab308',      // Yellow 500
  poor: '#f97316',      // Orange 500
  bad: '#ef4444',       // Red 500
  unknown: '#64748b',   // Slate 500
};

export const QUALITY_LABELS: Record<ExtendedSignalQuality, string> = {
  excellent: 'ممتاز',
  good: 'جيد',
  fair: 'مقبول',
  poor: 'ضعيف',
  bad: 'سيء',
  unknown: 'غير متوفر',
};

interface ThresholdSegment {
  min: number;
  max: number;
  minPct: number;
  maxPct: number;
  quality: SignalQuality;
}

interface SignalProfile {
  unit: string;
  isValidValue: (v: number) => boolean;
  minFloor: number;
  segments: ThresholdSegment[];
}

const isValidRsrp = (v: number): boolean => v < 0 && v >= -156;
const isValidRssi = (v: number): boolean => v < 0 && v >= -140;
const isValidRsrq = (v: number): boolean => v < 0 && v >= -30;
const isValidSinr = (v: number): boolean => v >= -30 && v <= 50;

const RSRP_SEGMENTS: ThresholdSegment[] = [
  { min: -75, max: -40, minPct: 90, maxPct: 100, quality: 'excellent' },
  { min: -88, max: -75, minPct: 70, maxPct: 90, quality: 'good' },
  { min: -100, max: -88, minPct: 45, maxPct: 70, quality: 'fair' },
  { min: -112, max: -100, minPct: 20, maxPct: 45, quality: 'poor' },
  { min: -130, max: -112, minPct: 1, maxPct: 20, quality: 'bad' },
];

const SINR_SEGMENTS: ThresholdSegment[] = [
  { min: 20, max: 35, minPct: 85, maxPct: 100, quality: 'excellent' },
  { min: 13, max: 20, minPct: 65, maxPct: 85, quality: 'good' },
  { min: 5, max: 13, minPct: 40, maxPct: 65, quality: 'fair' },
  { min: 0, max: 5, minPct: 20, maxPct: 40, quality: 'poor' },
  { min: -15, max: 0, minPct: 1, maxPct: 20, quality: 'bad' },
];

const RSRQ_SEGMENTS: ThresholdSegment[] = [
  { min: -8, max: -3, minPct: 85, maxPct: 100, quality: 'excellent' },
  { min: -11, max: -8, minPct: 65, maxPct: 85, quality: 'good' },
  { min: -15, max: -11, minPct: 40, maxPct: 65, quality: 'fair' },
  { min: -19, max: -15, minPct: 20, maxPct: 40, quality: 'poor' },
  { min: -25, max: -19, minPct: 1, maxPct: 20, quality: 'bad' },
];

const SIGNAL_PROFILES: Record<SignalType, SignalProfile> = {
  rsrp: {
    unit: 'dBm',
    isValidValue: isValidRsrp,
    minFloor: -140,
    segments: RSRP_SEGMENTS,
  },
  nrRsrp: {
    unit: 'dBm',
    isValidValue: isValidRsrp,
    minFloor: -140,
    segments: RSRP_SEGMENTS,
  },
  sinr: {
    unit: 'dB',
    isValidValue: isValidSinr,
    minFloor: -25,
    segments: SINR_SEGMENTS,
  },
  nrSinr: {
    unit: 'dB',
    isValidValue: isValidSinr,
    minFloor: -25,
    segments: SINR_SEGMENTS,
  },
  rsrq: {
    unit: 'dB',
    isValidValue: isValidRsrq,
    minFloor: -30,
    segments: RSRQ_SEGMENTS,
  },
  nrRsrq: {
    unit: 'dB',
    isValidValue: isValidRsrq,
    minFloor: -30,
    segments: RSRQ_SEGMENTS,
  },
  rssi: {
    unit: 'dBm',
    isValidValue: isValidRssi,
    minFloor: -125,
    segments: [
      { min: -65, max: -30, minPct: 85, maxPct: 100, quality: 'excellent' },
      { min: -75, max: -65, minPct: 65, maxPct: 85, quality: 'good' },
      { min: -85, max: -75, minPct: 45, maxPct: 65, quality: 'fair' },
      { min: -95, max: -85, minPct: 20, maxPct: 45, quality: 'poor' },
      { min: -115, max: -95, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },
  rscp: {
    unit: 'dBm',
    isValidValue: isValidRssi,
    minFloor: -135,
    segments: [
      { min: -75, max: -30, minPct: 85, maxPct: 100, quality: 'excellent' },
      { min: -85, max: -75, minPct: 65, maxPct: 85, quality: 'good' },
      { min: -95, max: -85, minPct: 45, maxPct: 65, quality: 'fair' },
      { min: -105, max: -95, minPct: 20, maxPct: 45, quality: 'poor' },
      { min: -125, max: -105, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },
  ecio: {
    unit: 'dB',
    isValidValue: isValidRsrq,
    minFloor: -30,
    segments: [
      { min: -6, max: -1, minPct: 85, maxPct: 100, quality: 'excellent' },
      { min: -10, max: -6, minPct: 65, maxPct: 85, quality: 'good' },
      { min: -15, max: -10, minPct: 40, maxPct: 65, quality: 'fair' },
      { min: -20, max: -15, minPct: 20, maxPct: 40, quality: 'poor' },
      { min: -30, max: -20, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },
};

const UNKNOWN_QUALITY: SignalQualityOutput = {
  quality: 'unknown',
  label: 'غير متوفر',
  color: '#64748b',
  percent: 0,
  valid: false,
};

/**
 * Evaluates cellular RF signal quality monotonically with strict physical validation.
 * - `0 dB` is valid for SINR/NR-SINR.
 * - Rejects `null`, `undefined`, `NaN`, positive power sentinels (`0`, `255`), and out-of-range values.
 * - Clamps below-min readings monotonically to `0–1%` per metric's own scale.
 */
export function calcSignalQuality(
  type: SignalType,
  value: number | null | undefined
): SignalQualityOutput {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return { ...UNKNOWN_QUALITY };
  }

  const profile = SIGNAL_PROFILES[type] || SIGNAL_PROFILES.rsrp;
  if (!profile.isValidValue(value)) {
    return { ...UNKNOWN_QUALITY };
  }

  for (const seg of profile.segments) {
    if (value >= seg.min) {
      const clampedVal = Math.min(seg.max, Math.max(seg.min, value));
      const span = seg.max - seg.min;
      const ratio = span > 0 ? (clampedVal - seg.min) / span : 1;
      const percent = Math.max(1, Math.min(100, Math.round(seg.minPct + ratio * (seg.maxPct - seg.minPct))));
      return {
        quality: seg.quality,
        percent,
        color: QUALITY_COLORS[seg.quality],
        label: QUALITY_LABELS[seg.quality],
        valid: true,
      };
    }
  }

  // Strictly below lowest segment: clamp monotonically between 0% and 1% using this metric's own minFloor
  const lowestSeg = profile.segments[profile.segments.length - 1];
  const floorRange = lowestSeg.min - profile.minFloor;
  const subRatio = floorRange > 0 ? Math.max(0, (value - profile.minFloor) / floorRange) : 0;
  const percent = subRatio > 0.5 ? 1 : 0;

  return {
    quality: 'bad',
    percent,
    color: QUALITY_COLORS.bad,
    label: QUALITY_LABELS.bad,
    valid: true,
  };
}

export interface AntennaAlignmentScore {
  score: number;
  sinrPct: number;
  rsrpPct: number;
  rsrqPct: number;
  color: string;
  label: string;
  advice: string;
  valid: boolean;
}

/**
 * Computes composite Antenna Alignment Index (AAI) with hardware-accurate modulation guidance.
 */
export function calcAntennaAlignmentScore(
  sinr: number | null | undefined,
  rsrp: number | null | undefined,
  rsrq?: number | null,
  maxDlModulation: '64QAM' | '256QAM' = '64QAM'
): AntennaAlignmentScore {
  const sinrRes = calcSignalQuality('sinr', sinr);
  const rsrpRes = calcSignalQuality('rsrp', rsrp);
  const rsrqRes = calcSignalQuality('rsrq', rsrq);

  if (!rsrpRes.valid) {
    return {
      score: 0,
      sinrPct: 0,
      rsrpPct: 0,
      rsrqPct: 0,
      color: '#64748b',
      label: 'غير متصل بالبرج',
      advice: 'تأكد من توصيل أسلاك الهوائي SMA بإحكام بمنافذ الراوتر وتوجيهه مبدئياً نحو أقرب برج.',
      valid: false,
    };
  }

  const effectiveSinrPct = sinrRes.valid ? sinrRes.percent : 0;
  const combinedScore = rsrqRes.valid
    ? Math.round(effectiveSinrPct * 0.55 + rsrpRes.percent * 0.35 + rsrqRes.percent * 0.1)
    : Math.round(effectiveSinrPct * 0.6 + rsrpRes.percent * 0.4);

  let color = '#ef4444';
  let label = 'توجيه ضعيف';
  let advice = 'حرّك الهوائي ببطء بزوايا 5 درجات وراقب تحسن قيم SINR و RSRP.';

  if (combinedScore >= 85) {
    color = '#10b981';
    label = 'توجيه مثالي (Sweet Spot)';
    advice =
      maxDlModulation === '256QAM'
        ? 'أنت في البؤرة المثالية للبرج! الإشارة مهيأة لأعلى استقرار وتضمين يصل إلى 256QAM.'
        : 'أنت في البؤرة المثالية للبرج! الإشارة مهيأة لأقصى استقرار وتضمين 64QAM على راوترك.';
  } else if (combinedScore >= 70) {
    color = '#22c55e';
    label = 'توجيه ممتاز جداً';
    advice = 'جودة إشارة ممتازة ومستقرة، يمكنك تثبيت الهوائي في هذا الاتجاه.';
  } else if (combinedScore >= 50) {
    color = '#eab308';
    label = 'توجيه متوسط / مقبول';
    advice = 'الإشارة مقبولة وهناك مجال لتحسين نقاء الإشارة (SINR) بتعديل طفيف في زاوية التوجيه.';
  } else if (combinedScore >= 30) {
    color = '#f97316';
    label = 'توجيه يحتاج لتحسين';
    advice = 'يوجد تداخل أو عائق في المسار. جرّب رفع الهوائي للأعلى أو تغيير الزاوية تدريجياً.';
  }

  if (rsrpRes.percent >= 70 && sinrRes.valid && sinrRes.percent < 40) {
    advice =
      'تنبيه هندسي: قوة الإشارة (RSRP) عالية لكن النقاء (SINR) منخفض بسبب التداخل. أدر الهوائي قليلاً لتقليل التشويش من الأبراج المجاورة.';
  }

  return {
    score: combinedScore,
    sinrPct: effectiveSinrPct,
    rsrpPct: rsrpRes.percent,
    rsrqPct: rsrqRes.valid ? rsrqRes.percent : 0,
    color,
    label,
    advice,
    valid: true,
  };
}

export function calcSignalBars(signalStrength: number | null | undefined): number {
  if (signalStrength === null || signalStrength === undefined || !Number.isFinite(signalStrength)) {
    return 0;
  }
  return Math.max(0, Math.min(5, Math.round(signalStrength)));
}

// ============================================================================
// Official Huawei HiLink CurrentNetworkType / CurrentNetworkTypeEx Mapping
// ============================================================================

export type NetworkGeneration = '2G' | '3G' | '4G' | '4G+' | '5G' | 'UNKNOWN';

export interface NetworkTypeInfo {
  code: number;
  label: string;
  generation: NetworkGeneration;
  color: string;
}

const NETWORK_TYPE_TABLE: Record<number, { label: string; generation: NetworkGeneration }> = {
  0: { label: 'لا توجد خدمة', generation: 'UNKNOWN' },
  1: { label: '2G GSM', generation: '2G' },
  2: { label: '2G GPRS', generation: '2G' },
  3: { label: '2G EDGE', generation: '2G' },
  4: { label: '3G WCDMA', generation: '3G' },
  5: { label: '3G HSDPA', generation: '3G' },
  6: { label: '3G HSUPA', generation: '3G' },
  7: { label: '3G HSPA', generation: '3G' },
  8: { label: '3G TD-SCDMA', generation: '3G' },
  9: { label: '3G HSPA+', generation: '3G' },
  17: { label: '3G HSPA+ (DC)', generation: '3G' },
  19: { label: '4G LTE', generation: '4G' },
  41: { label: '3G UMTS', generation: '3G' },
  42: { label: '3G HSDPA', generation: '3G' },
  43: { label: '3G HSUPA', generation: '3G' },
  44: { label: '3G HSPA', generation: '3G' },
  45: { label: '3G HSPA+', generation: '3G' },
  46: { label: '3G DC-HSPA+', generation: '3G' },
  64: { label: '3G HSPA+ (64QAM)', generation: '3G' },
  65: { label: '3G HSPA+ (MIMO)', generation: '3G' },
  101: { label: '4G LTE', generation: '4G' },
  1011: { label: '4G+ LTE-A (CA)', generation: '4G+' },
  108: { label: '5G NSA', generation: '5G' },
  109: { label: '5G SA', generation: '5G' },
  111: { label: '5G NR', generation: '5G' },
};

export function getNetworkColor(gen: string): string {
  switch (gen) {
    case '5G':
      return '#a855f7'; // Purple 500
    case '4G+':
      return '#06b6d4'; // Cyan 500
    case '4G':
      return '#22c55e'; // Green 500
    case '3G':
      return '#eab308'; // Yellow 500
    case '2G':
      return '#f97316'; // Orange 500
    default:
      return '#64748b'; // Slate 500
  }
}

/**
 * Decodes Huawei `CurrentNetworkTypeEx` / `CurrentNetworkType` per official HiLink specification:
 * - `44`   -> `3G HSPA` (`3G`)
 * - `101`  -> `4G LTE` (`4G`)
 * - `1011` -> `4G+ LTE-A (CA)` (`4G+`)
 * - `111`  -> `5G NR` (`5G`)
 * - Unknown/empty -> `غير معروف` (`UNKNOWN`) — NEVER defaults to `4G`.
 */
export function getNetworkTypeInfo(code: number | string | null | undefined): NetworkTypeInfo {
  if (code === null || code === undefined || code === '') {
    return {
      code: -1,
      label: 'غير معروف',
      generation: 'UNKNOWN',
      color: '#64748b',
    };
  }

  const num = typeof code === 'number' ? code : parseInt(String(code).trim(), 10);
  if (!Number.isFinite(num)) {
    return {
      code: -1,
      label: 'غير معروف',
      generation: 'UNKNOWN',
      color: '#64748b',
    };
  }

  const match = NETWORK_TYPE_TABLE[num];
  if (!match) {
    return {
      code: num,
      label: 'غير معروف',
      generation: 'UNKNOWN',
      color: '#64748b',
    };
  }

  return {
    code: num,
    label: match.label,
    generation: match.generation,
    color: getNetworkColor(match.generation),
  };
}

export function getNetworkTypeLabel(type: number | null | undefined): string {
  return getNetworkTypeInfo(type).label;
}

export function getNetworkGeneration(type: number | null | undefined): '2G' | '3G' | '4G' | '4G+' | '5G' | '' {
  const gen = getNetworkTypeInfo(type).generation;
  return gen === 'UNKNOWN' ? '' : gen;
}
