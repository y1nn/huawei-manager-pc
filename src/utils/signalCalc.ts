import type { SignalQuality, SignalQualityResult } from '../api/types';

export type SignalType = 'rsrp' | 'rsrq' | 'sinr' | 'rssi' | 'rscp' | 'ecio' | 'nrRsrp' | 'nrRsrq' | 'nrSinr';

export const QUALITY_COLORS: Record<SignalQuality, string> = {
  excellent: '#10b981', // Emerald 500
  good: '#22c55e',      // Green 500
  fair: '#eab308',      // Yellow 500
  poor: '#f97316',      // Orange 500
  bad: '#ef4444',       // Red 500
};

export const QUALITY_LABELS: Record<SignalQuality, string> = {
  excellent: 'ممتاز',
  good: 'جيد',
  fair: 'مقبول',
  poor: 'ضعيف',
  bad: 'سيء',
};

interface ThresholdSegment {
  min: number;
  max: number;
  minPct: number;
  maxPct: number;
  quality: SignalQuality;
}

// جداول المعايرة الهندسية الدقيقة لنسب جودة الإشارة حسب معايير 3GPP & Huawei
const SIGNAL_PROFILES: Record<SignalType, {
  unit: string;
  invalidIfZero: boolean;
  segments: ThresholdSegment[];
}> = {
  // RSRP (Reference Signal Received Power) في شبكات LTE و 5G (dBm)
  rsrp: {
    unit: 'dBm',
    invalidIfZero: true,
    segments: [
      { min: -75, max: -40, minPct: 90, maxPct: 100, quality: 'excellent' },
      { min: -88, max: -75, minPct: 70, maxPct: 90, quality: 'good' },
      { min: -100, max: -88, minPct: 45, maxPct: 70, quality: 'fair' },
      { min: -112, max: -100, minPct: 20, maxPct: 45, quality: 'poor' },
      { min: -130, max: -112, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },
  nrRsrp: {
    unit: 'dBm',
    invalidIfZero: true,
    segments: [
      { min: -75, max: -40, minPct: 90, maxPct: 100, quality: 'excellent' },
      { min: -88, max: -75, minPct: 70, maxPct: 90, quality: 'good' },
      { min: -100, max: -88, minPct: 45, maxPct: 70, quality: 'fair' },
      { min: -112, max: -100, minPct: 20, maxPct: 45, quality: 'poor' },
      { min: -130, max: -112, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },

  // SINR (Signal to Interference plus Noise Ratio) بنقاء الإشارة وخلوها من التشويش (dB)
  sinr: {
    unit: 'dB',
    invalidIfZero: false,
    segments: [
      { min: 20, max: 35, minPct: 85, maxPct: 100, quality: 'excellent' },
      { min: 13, max: 20, minPct: 65, maxPct: 85, quality: 'good' },
      { min: 5, max: 13, minPct: 40, maxPct: 65, quality: 'fair' },
      { min: 0, max: 5, minPct: 20, maxPct: 40, quality: 'poor' },
      { min: -15, max: 0, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },
  nrSinr: {
    unit: 'dB',
    invalidIfZero: false,
    segments: [
      { min: 20, max: 35, minPct: 85, maxPct: 100, quality: 'excellent' },
      { min: 13, max: 20, minPct: 65, maxPct: 85, quality: 'good' },
      { min: 5, max: 13, minPct: 40, maxPct: 65, quality: 'fair' },
      { min: 0, max: 5, minPct: 20, maxPct: 40, quality: 'poor' },
      { min: -15, max: 0, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },

  // RSRQ (Reference Signal Received Quality) جودة الحزم وتأثير الحمل والتشويش (dB)
  rsrq: {
    unit: 'dB',
    invalidIfZero: false,
    segments: [
      { min: -8, max: -3, minPct: 85, maxPct: 100, quality: 'excellent' },
      { min: -11, max: -8, minPct: 65, maxPct: 85, quality: 'good' },
      { min: -15, max: -11, minPct: 40, maxPct: 65, quality: 'fair' },
      { min: -19, max: -15, minPct: 20, maxPct: 40, quality: 'poor' },
      { min: -25, max: -19, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },
  nrRsrq: {
    unit: 'dB',
    invalidIfZero: false,
    segments: [
      { min: -8, max: -3, minPct: 85, maxPct: 100, quality: 'excellent' },
      { min: -11, max: -8, minPct: 65, maxPct: 85, quality: 'good' },
      { min: -15, max: -11, minPct: 40, maxPct: 65, quality: 'fair' },
      { min: -19, max: -15, minPct: 20, maxPct: 40, quality: 'poor' },
      { min: -25, max: -19, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },

  // RSSI (Received Signal Strength Indicator) الطاقة الكلية للنطاق (dBm)
  rssi: {
    unit: 'dBm',
    invalidIfZero: true,
    segments: [
      { min: -65, max: -30, minPct: 85, maxPct: 100, quality: 'excellent' },
      { min: -75, max: -65, minPct: 65, maxPct: 85, quality: 'good' },
      { min: -85, max: -75, minPct: 45, maxPct: 65, quality: 'fair' },
      { min: -95, max: -85, minPct: 20, maxPct: 45, quality: 'poor' },
      { min: -115, max: -95, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },

  // 3G RSCP (Received Signal Code Power)
  rscp: {
    unit: 'dBm',
    invalidIfZero: true,
    segments: [
      { min: -75, max: -30, minPct: 85, maxPct: 100, quality: 'excellent' },
      { min: -85, max: -75, minPct: 65, maxPct: 85, quality: 'good' },
      { min: -95, max: -85, minPct: 45, maxPct: 65, quality: 'fair' },
      { min: -105, max: -95, minPct: 20, maxPct: 45, quality: 'poor' },
      { min: -125, max: -105, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },

  // 3G Ec/Io
  ecio: {
    unit: 'dB',
    invalidIfZero: false,
    segments: [
      { min: -6, max: 0, minPct: 85, maxPct: 100, quality: 'excellent' },
      { min: -10, max: -6, minPct: 65, maxPct: 85, quality: 'good' },
      { min: -15, max: -10, minPct: 40, maxPct: 65, quality: 'fair' },
      { min: -20, max: -15, minPct: 20, maxPct: 40, quality: 'poor' },
      { min: -30, max: -20, minPct: 1, maxPct: 20, quality: 'bad' },
    ],
  },
};

/**
 * حساب جودة ونسبة الإشارة المئوية بدقة رياضية وهندسية متناهية
 * تضمن تمثيل العداد الدائري بشكل دقيق ومتوافق مع تقييم جودة الإشارة
 */
export function calcSignalQuality(type: SignalType, value: number): SignalQualityResult {
  const profile = SIGNAL_PROFILES[type] || SIGNAL_PROFILES.rsrp;

  // إذا كانت القيمة 0 في مقاييس القدرة السالبة (كالـ RSRP أو RSSI)، فهذا يعني انعدام الإشارة أو عدم توفر بيانات
  if (profile.invalidIfZero && (value === 0 || value < -140)) {
    return {
      quality: 'bad',
      percent: 0,
      color: '#64748b',
      label: 'لا توجد إشارة',
    };
  }

  // البحث في الشرائح المعايرة هندسياً
  let quality: SignalQuality = 'bad';
  let percent = 0;

  for (const seg of profile.segments) {
    if (value >= seg.min) {
      quality = seg.quality;
      // استيفاء خطي نسبي داخل الشريحة المحددة
      const clampedVal = Math.min(seg.max, Math.max(seg.min, value));
      const ratio = (clampedVal - seg.min) / (seg.max - seg.min);
      percent = seg.minPct + ratio * (seg.maxPct - seg.minPct);
      break;
    }
  }

  // إذا كانت القيمة أقل من الحد الأدنى لجميع الشرائح
  if (percent === 0) {
    quality = 'bad';
    percent = Math.max(0, Math.min(10, Math.round(((value + 140) / 30) * 10)));
  }

  const finalPercent = Math.max(0, Math.min(100, Math.round(percent)));

  return {
    quality,
    percent: finalPercent,
    color: QUALITY_COLORS[quality],
    label: QUALITY_LABELS[quality],
  };
}

/**
 * حساب مؤشر توجيه الأنتينا المركّب (Antenna Alignment Index - AAI)
 * معادلة هندسية تزن نقاء الإشارة SINR بنسبة 60% وقوة الالتقاط RSRP بنسبة 40%
 */
export function calcAntennaAlignmentScore(sinr: number, rsrp: number): {
  score: number;
  sinrPct: number;
  rsrpPct: number;
  color: string;
  label: string;
  advice: string;
} {
  const sinrRes = calcSignalQuality('sinr', sinr);
  const rsrpRes = calcSignalQuality('rsrp', rsrp);

  if (rsrp === 0 || rsrp < -135) {
    return {
      score: 0,
      sinrPct: 0,
      rsrpPct: 0,
      color: '#64748b',
      label: 'غير متصل بالبرج',
      advice: 'تأكد من توصيل أسلاك الهوائي SMA بإحكام بمنافذ الراوتر وتوجيهه مبدئياً نحو أقرب برج.',
    };
  }

  const combinedScore = Math.round(sinrRes.percent * 0.6 + rsrpRes.percent * 0.4);

  let color = '#ef4444';
  let label = 'توجيه ضعيف';
  let advice = 'حرك الهوائي ببطء بزوايا 5 درجات حتى يبدأ معدل الرنين بالنغمة بالتسارع.';

  if (combinedScore >= 85) {
    color = '#10b981';
    label = 'توجيه مثالي ومثبت (Sweet Spot)';
    advice = 'أنت في البؤرة المثالية للبرج! تم قفل أعلى سرعة وأفضل معدل تضمين 256QAM.';
  } else if (combinedScore >= 70) {
    color = '#22c55e';
    label = 'توجيه ممتاز جداً';
    advice = 'جودة إشارة ممتازة ومستقرة، يمكنك شد براغي التثبيت للهوائي.';
  } else if (combinedScore >= 50) {
    color = '#eab308';
    label = 'توجيه متوسط / مقبول';
    advice = 'الإشارة مقبولة ولكن هناك مجال لتحسين SINR بتحريك خفيف يميناً أو يساراً.';
  } else if (combinedScore >= 30) {
    color = '#f97316';
    label = 'توجيه يحتاج لتحسين';
    advice = 'هناك تشويش عالي أو حاجز خرساني. جرب رفع الهوائي متراً واحداً لأعلى.';
  }

  // كشف حالات التداخل الراديوي الخاصة (RF Collision & Overlap)
  if (rsrpRes.percent >= 70 && sinrRes.percent < 40) {
    advice = '⚠️ تنبيه هندسي: إشارة البرج قوية ولكن التشويش عالي (CRS Interference)! أدر الهوائي قليلاً لحجب البرج المتداخل.';
  }

  return {
    score: combinedScore,
    sinrPct: sinrRes.percent,
    rsrpPct: rsrpRes.percent,
    color,
    label,
    advice,
  };
}

export function calcSignalBars(signalStrength: number): number {
  return Math.max(0, Math.min(5, Math.round(signalStrength)));
}

// خريطة أنواع الشبكة من أكواد فيرموير راوترات هواوي الرسمية
const NETWORK_TYPE_MAP: Record<number, string> = {
  0: 'لا توجد خدمة',
  1: 'GSM', 2: 'GPRS', 3: 'EDGE',
  4: 'WCDMA', 5: 'HSDPA', 6: 'HSUPA', 7: 'HSPA',
  8: 'TD-SCDMA', 9: 'HSPA+',
  17: 'HSPA+(DC Dual Carrier)',
  19: 'LTE (4G)',
  41: 'UMTS',
  44: 'LTE+ (Carrier Aggregation)',
  64: 'HSPA+ (64QAM)',
  65: 'HSPA+ (MIMO)',
  101: 'LTE-Advanced (CA)',
  108: '5G NSA (Non-Standalone)',
  109: '5G SA (Standalone)',
  1011: '5G NR (New Radio)',
};

export function getNetworkTypeLabel(type: number): string {
  return NETWORK_TYPE_MAP[type] || `غير معروف (${type})`;
}

export function getNetworkGeneration(type: number): '2G' | '3G' | '4G' | '4G+' | '5G' | '' {
  if (type === 0) return '';
  if ([1, 2, 3].includes(type)) return '2G';
  if ([4, 5, 6, 7, 8, 9, 17, 41, 64, 65].includes(type)) return '3G';
  if (type === 19) return '4G';
  if ([44, 101].includes(type)) return '4G+';
  if ([1011, 108, 109].includes(type)) return '5G';
  return '4G';
}

export function getNetworkColor(gen: string): string {
  switch (gen) {
    case '5G': return '#a855f7';  // Purple 500
    case '4G+': return '#06b6d4'; // Cyan 500
    case '4G': return '#22c55e';  // Green 500
    case '3G': return '#eab308';  // Yellow 500
    case '2G': return '#f97316';  // Orange 500
    default: return '#64748b';    // Slate 500
  }
}
