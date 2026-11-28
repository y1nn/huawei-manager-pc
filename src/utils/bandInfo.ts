import type { BandItem } from '../api/types';

// ============================================================================
// 1. 3GPP 4G LTE Bands Database (Strictly 64-bit HiLink-Compatible LTE Bands)
// ============================================================================

export const LTE_BANDS: BandItem[] = [
  // --- 4G FDD Bands (Frequency Division Duplex) ---
  { id: 'B1', name: 'B1-2100', frequency: '2100 MHz (DL 2110-2170 / UL 1920-1980)', hexValue: '1', type: 'FDD' },
  { id: 'B2', name: 'B2-1900', frequency: '1900 MHz (DL 1930-1990 / UL 1850-1910)', hexValue: '2', type: 'FDD' },
  { id: 'B3', name: 'B3-1800', frequency: '1800 MHz (DL 1805-1880 / UL 1710-1785)', hexValue: '4', type: 'FDD' },
  { id: 'B4', name: 'B4-1700', frequency: '1700/2100 AWS (DL 2110-2155 / UL 1710-1755)', hexValue: '8', type: 'FDD' },
  { id: 'B5', name: 'B5-850', frequency: '850 MHz (DL 869-894 / UL 824-849)', hexValue: '10', type: 'FDD' },
  { id: 'B7', name: 'B7-2600', frequency: '2600 MHz (DL 2620-2690 / UL 2500-2570)', hexValue: '40', type: 'FDD' },
  { id: 'B8', name: 'B8-900', frequency: '900 MHz (DL 925-960 / UL 880-915)', hexValue: '80', type: 'FDD' },
  { id: 'B11', name: 'B11-1500', frequency: '1500 MHz PDC (DL 1475.9-1495.9)', hexValue: '400', type: 'FDD' },
  { id: 'B12', name: 'B12-700', frequency: '700 MHz US (DL 729-746 / UL 699-716)', hexValue: '800', type: 'FDD' },
  { id: 'B13', name: 'B13-700', frequency: '700 MHz US (DL 746-756 / UL 777-787)', hexValue: '1000', type: 'FDD' },
  { id: 'B14', name: 'B14-700', frequency: '700 MHz FirstNet (DL 758-768 / UL 788-798)', hexValue: '2000', type: 'FDD' },
  { id: 'B17', name: 'B17-700', frequency: '700 MHz US (DL 734-746 / UL 704-716)', hexValue: '10000', type: 'FDD' },
  { id: 'B18', name: 'B18-850', frequency: '850 MHz Japan (DL 860-875 / UL 815-830)', hexValue: '20000', type: 'FDD' },
  { id: 'B19', name: 'B19-850', frequency: '850 MHz Japan (DL 875-890 / UL 830-845)', hexValue: '40000', type: 'FDD' },
  { id: 'B20', name: 'B20-800', frequency: '800 MHz EU DD (DL 791-821 / UL 832-862)', hexValue: '80000', type: 'FDD' },
  { id: 'B21', name: 'B21-1500', frequency: '1500 MHz Japan (DL 1495.9-1510.9)', hexValue: '100000', type: 'FDD' },
  { id: 'B24', name: 'B24-1600', frequency: '1600 MHz L-Band (DL 1525-1559)', hexValue: '800000', type: 'FDD' },
  { id: 'B25', name: 'B25-1900', frequency: '1900 MHz Extended (DL 1930-1995)', hexValue: '1000000', type: 'FDD' },
  { id: 'B26', name: 'B26-850', frequency: '850 MHz Extended (DL 859-894)', hexValue: '2000000', type: 'FDD' },
  { id: 'B28', name: 'B28-700', frequency: '700 MHz APT (DL 758-803 / UL 703-748)', hexValue: '8000000', type: 'FDD' },
  { id: 'B29', name: 'B29-700', frequency: '700 MHz SDL (DL 717-728 MHz)', hexValue: '10000000', type: 'FDD' },
  { id: 'B30', name: 'B30-2300', frequency: '2300 MHz WCS (DL 2350-2360)', hexValue: '20000000', type: 'FDD' },
  { id: 'B31', name: 'B31-450', frequency: '450 MHz (DL 462.5-467.5)', hexValue: '40000000', type: 'FDD' },
  { id: 'B32', name: 'B32-1500', frequency: '1500 MHz L-Band SDL (DL 1452-1496)', hexValue: '80000000', type: 'FDD' },

  // --- 4G TDD Bands (Time Division Duplex) ---
  { id: 'B34', name: 'B34-2000', frequency: '2000 MHz (2010-2025 MHz)', hexValue: '200000000', type: 'TDD' },
  { id: 'B37', name: 'B37-1900', frequency: '1900 MHz (1910-1930 MHz)', hexValue: '1000000000', type: 'TDD' },
  { id: 'B38', name: 'B38-2600', frequency: '2600 MHz (2570-2620 MHz)', hexValue: '2000000000', type: 'TDD' },
  { id: 'B39', name: 'B39-1900', frequency: '1900 MHz (1880-1920 MHz)', hexValue: '4000000000', type: 'TDD' },
  { id: 'B40', name: 'B40-2300', frequency: '2300 MHz (2300-2400 MHz)', hexValue: '8000000000', type: 'TDD' },
  { id: 'B41', name: 'B41-2500', frequency: '2500 MHz BRS/EBS (2496-2690 MHz)', hexValue: '10000000000', type: 'TDD' },
  { id: 'B42', name: 'B42-3500', frequency: '3500 MHz CBRS (3400-3600 MHz)', hexValue: '20000000000', type: 'TDD' },
  { id: 'B43', name: 'B43-3700', frequency: '3700 MHz (3600-3800 MHz)', hexValue: '40000000000', type: 'TDD' },
  { id: 'B44', name: 'B44-700', frequency: '700 MHz China (703-803 MHz)', hexValue: '80000000000', type: 'TDD' },
  { id: 'B46', name: 'B46-5200', frequency: '5200 MHz LAA (5150-5925 MHz)', hexValue: '200000000000', type: 'TDD' },
  { id: 'B47', name: 'B47-5900', frequency: '5900 MHz V2X (5855-5925 MHz)', hexValue: '400000000000', type: 'TDD' },
  { id: 'B48', name: 'B48-3500', frequency: '3500 MHz CBRS USA (3550-3700 MHz)', hexValue: '800000000000', type: 'TDD' },
  { id: 'B50', name: 'B50-1500', frequency: '1500 MHz (1432-1517 MHz)', hexValue: '2000000000000', type: 'TDD' },
  { id: 'B51', name: 'B51-1500', frequency: '1500 MHz (1427-1432 MHz)', hexValue: '4000000000000', type: 'TDD' },
  { id: 'B52', name: 'B52-3300', frequency: '3300 MHz (3300-3400 MHz)', hexValue: '8000000000000', type: 'TDD' },
  { id: 'B53', name: 'B53-2500', frequency: '2500 MHz Globalstar (2483.5-2495 MHz)', hexValue: '10000000000000', type: 'TDD' },
];

const LTE_BAND_ENTRIES: Array<{ band: BandItem; mask: bigint }> = LTE_BANDS.map((band) => ({
  band,
  mask: BigInt('0x' + band.hexValue),
}));

/** Canonical Huawei "All / Auto" wildcard masks (strictly avoids arbitrary user CA combos) */
export const AUTO_HEX_LIST = [
  '7FFFFFFFFFFFFFFF',
  '7FFFFFFFFFFFFFF',
  'FFFFFFFFFFFFFFFF',
  '1E20000095',
  '800D5',
  '7FFFFFFF',
  '3FFFFFFF',
] as const;

const AUTO_HEX_SET = new Set<string>(AUTO_HEX_LIST);

function normalizeHex(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = raw.trim().replace(/^0x/i, '').toUpperCase();
  if (!cleaned || !/^[0-9A-F]+$/.test(cleaned)) return '';
  const stripped = cleaned.replace(/^0+/, '');
  return stripped || '0';
}

function parseHexBigInt(raw?: string | null): bigint | null {
  const norm = normalizeHex(raw);
  if (!norm) return null;
  try {
    return BigInt('0x' + norm);
  } catch {
    return null;
  }
}

/**
 * Determines whether a HiLink `<LTEBand>` hex mask represents "Auto / All Bands".
 * Prefers comparing against the router's actual `supported4gHex` from `/api/net/net-mode-list`.
 */
export function isAutoLteBandHex(hexStr: string, supported4gHex?: string): boolean {
  const cleanHex = normalizeHex(hexStr);
  if (!cleanHex || cleanHex === '0') return false;

  if (supported4gHex) {
    const cleanSupported = normalizeHex(supported4gHex);
    if (cleanSupported && cleanSupported !== '0' && cleanHex === cleanSupported) {
      return true;
    }
  }

  return AUTO_HEX_SET.has(cleanHex);
}

/**
 * Decodes a HiLink `<LTEBand>` bitmask into known BandItem display names (e.g. `['B3-1800', 'B28-700']`).
 */
export function parseBandFromHex(bandHex: string, supported4gHex?: string): string[] {
  if (!bandHex) return [];
  if (isAutoLteBandHex(bandHex, supported4gHex)) {
    return ['Auto (تلقائي شامل)'];
  }
  const val = parseHexBigInt(bandHex);
  if (val === null || val === 0n) return [];

  const activeBands: string[] = [];
  for (const entry of LTE_BAND_ENTRIES) {
    if ((val & entry.mask) === entry.mask) {
      activeBands.push(entry.band.name);
    }
  }
  return activeBands;
}

/**
 * Decodes a HiLink `<LTEBand>` bitmask into a concise label such as `B3 + B28`
 * or `'تلقائي (جميع الترددات)'`. Matches ONLY known 3GPP bands in `LTE_BANDS`.
 */
export function decodeLteBand(hexStr: string, supported4gHex?: string): string {
  if (!hexStr) return '';
  if (isAutoLteBandHex(hexStr, supported4gHex)) {
    return 'تلقائي (جميع الترددات)';
  }
  const cleanHex = normalizeHex(hexStr);
  const val = parseHexBigInt(cleanHex);
  if (val === null || val === 0n) return cleanHex || hexStr;

  const matchedIds: string[] = [];
  for (const entry of LTE_BAND_ENTRIES) {
    if ((val & entry.mask) === entry.mask) {
      matchedIds.push(entry.band.id);
    }
  }
  return matchedIds.length > 0 ? matchedIds.join(' + ') : cleanHex;
}

/**
 * Extracts individual single-band hex strings from a combined `<LTEBand>` bitmask.
 * Returns `[]` when the mask represents Auto/All.
 */
export function extractBandsFromHex(hexStr: string, supported4gHex?: string): string[] {
  if (!hexStr) return [];
  if (isAutoLteBandHex(hexStr, supported4gHex)) {
    return [];
  }
  const val = parseHexBigInt(hexStr);
  if (val === null || val === 0n) return [];

  const result: string[] = [];
  for (const entry of LTE_BAND_ENTRIES) {
    if ((val & entry.mask) === entry.mask) {
      result.push(entry.band.hexValue.toUpperCase());
    }
  }
  return result;
}

/**
 * Combines selected LTE band hex masks via BigInt bitwise OR.
 */
export function combineBandHexes(hexValues: string[], fallbackAutoHex = '7FFFFFFFFFFFFFFF'): string {
  let mask = 0n;
  for (const hex of hexValues) {
    const parsed = parseHexBigInt(hex);
    if (parsed !== null) {
      mask |= parsed;
    }
  }
  return mask > 0n ? mask.toString(16).toUpperCase() : normalizeHex(fallbackAutoHex) || '7FFFFFFFFFFFFFFF';
}

export function getBandName(hexCode: string, supported4gHex?: string): string {
  if (!hexCode) return '';
  const decoded = decodeLteBand(hexCode, supported4gHex);
  const norm = normalizeHex(hexCode);
  if (decoded && decoded !== norm) return decoded;
  const band = LTE_BANDS.find((b) => normalizeHex(b.hexValue) === norm);
  return band?.name || hexCode;
}

// ============================================================================
// 2. 3GPP EARFCN & NR-ARFCN Decoder (TS 36.101 & TS 38.104)
// ============================================================================

export interface ArfcnDetails {
  band: string;              // '1', '3', '28', 'N78'
  bandNumber: number;        // 1, 3, 28, 78
  generation: '4G' | '5G';
  duplex: 'FDD' | 'TDD' | 'SDL';
  dlFreqMhz: number;
  ulFreqMhz?: number;
  description: string;
  arabicDescription: string;
}

interface LteEarfcnRange {
  band: number;
  duplex: 'FDD' | 'TDD' | 'SDL';
  dlStart: number;
  dlEnd: number;
  fDlOffset: number;
  ulStart?: number;
  ulEnd?: number;
  fUlOffset?: number;
  name: string;
  arName: string;
}

// 3GPP TS 36.101 Table 5.7.3-1 (E-UTRA Channel numbers)
const LTE_EARFCN_TABLE: LteEarfcnRange[] = [
  { band: 1, duplex: 'FDD', dlStart: 0, dlEnd: 599, fDlOffset: 2110, ulStart: 18000, ulEnd: 18599, fUlOffset: 1920, name: 'B1 (2100 MHz IMT)', arName: 'تردد 2100 ميجاهرتز' },
  { band: 2, duplex: 'FDD', dlStart: 600, dlEnd: 1199, fDlOffset: 1930, ulStart: 18600, ulEnd: 19199, fUlOffset: 1850, name: 'B2 (1900 MHz PCS)', arName: 'تردد 1900 ميجاهرتز' },
  { band: 3, duplex: 'FDD', dlStart: 1200, dlEnd: 1949, fDlOffset: 1805, ulStart: 19200, ulEnd: 19949, fUlOffset: 1710, name: 'B3 (1800 MHz DCS)', arName: 'تردد 1800 ميجاهرتز الأساسي' },
  { band: 4, duplex: 'FDD', dlStart: 1950, dlEnd: 2399, fDlOffset: 2110, ulStart: 19950, ulEnd: 20399, fUlOffset: 1710, name: 'B4 (1700/2100 AWS)', arName: 'تردد 1700/2100 ميجاهرتز' },
  { band: 5, duplex: 'FDD', dlStart: 2400, dlEnd: 2649, fDlOffset: 869, ulStart: 20400, ulEnd: 20649, fUlOffset: 824, name: 'B5 (850 MHz CLR)', arName: 'تردد 850 ميجاهرتز' },
  { band: 7, duplex: 'FDD', dlStart: 2750, dlEnd: 3449, fDlOffset: 2620, ulStart: 20750, ulEnd: 21449, fUlOffset: 2500, name: 'B7 (2600 MHz IMT-E)', arName: 'تردد 2600 ميجاهرتز عالي السرعة' },
  { band: 8, duplex: 'FDD', dlStart: 3450, dlEnd: 3799, fDlOffset: 925, ulStart: 21450, ulEnd: 21799, fUlOffset: 880, name: 'B8 (900 MHz GSM)', arName: 'تردد 900 ميجاهرتز' },
  { band: 11, duplex: 'FDD', dlStart: 4750, dlEnd: 4949, fDlOffset: 1475.9, ulStart: 22750, ulEnd: 22949, fUlOffset: 1427.9, name: 'B11 (1500 MHz Lower)', arName: 'تردد 1500 ميجاهرتز' },
  { band: 12, duplex: 'FDD', dlStart: 5010, dlEnd: 5179, fDlOffset: 729, ulStart: 23010, ulEnd: 23179, fUlOffset: 699, name: 'B12 (700 MHz a/b/c)', arName: 'تردد 700 ميجاهرتز المنخفض' },
  { band: 13, duplex: 'FDD', dlStart: 5180, dlEnd: 5279, fDlOffset: 746, ulStart: 23180, ulEnd: 23279, fUlOffset: 777, name: 'B13 (700 MHz Upper c)', arName: 'تردد 700 ميجاهرتز العلوي' },
  { band: 14, duplex: 'FDD', dlStart: 5280, dlEnd: 5379, fDlOffset: 758, ulStart: 23280, ulEnd: 23379, fUlOffset: 788, name: 'B14 (700 MHz FirstNet)', arName: 'تردد 700 ميجاهرتز FirstNet' },
  { band: 17, duplex: 'FDD', dlStart: 5730, dlEnd: 5849, fDlOffset: 734, ulStart: 23730, ulEnd: 23849, fUlOffset: 704, name: 'B17 (700 MHz b/c)', arName: 'تردد 700 ميجاهرتز' },
  { band: 18, duplex: 'FDD', dlStart: 5850, dlEnd: 5999, fDlOffset: 860, ulStart: 23850, ulEnd: 23999, fUlOffset: 815, name: 'B18 (850 MHz Japan)', arName: 'تردد 850 ميجاهرتز' },
  { band: 19, duplex: 'FDD', dlStart: 6000, dlEnd: 6149, fDlOffset: 875, ulStart: 24000, ulEnd: 24149, fUlOffset: 830, name: 'B19 (850 MHz Japan)', arName: 'تردد 850 ميجاهرتز' },
  { band: 20, duplex: 'FDD', dlStart: 6150, dlEnd: 6449, fDlOffset: 791, ulStart: 24150, ulEnd: 24449, fUlOffset: 832, name: 'B20 (800 MHz Digital Dividend)', arName: 'تردد 800 ميجاهرتز الأوروبي' },
  { band: 21, duplex: 'FDD', dlStart: 6450, dlEnd: 6599, fDlOffset: 1495.9, ulStart: 24450, ulEnd: 24599, fUlOffset: 1447.9, name: 'B21 (1500 MHz Upper)', arName: 'تردد 1500 ميجاهرتز' },
  { band: 24, duplex: 'FDD', dlStart: 7700, dlEnd: 8039, fDlOffset: 1525, ulStart: 25700, ulEnd: 26039, fUlOffset: 1626.5, name: 'B24 (1600 MHz L-Band)', arName: 'تردد 1600 ميجاهرتز' },
  { band: 25, duplex: 'FDD', dlStart: 8040, dlEnd: 8689, fDlOffset: 1930, ulStart: 26040, ulEnd: 26689, fUlOffset: 1850, name: 'B25 (1900 MHz Extended)', arName: 'تردد 1900 ميجاهرتز الممتد' },
  { band: 26, duplex: 'FDD', dlStart: 8690, dlEnd: 9039, fDlOffset: 859, ulStart: 26690, ulEnd: 27039, fUlOffset: 814, name: 'B26 (850 MHz Extended)', arName: 'تردد 850 ميجاهرتز الممتد' },
  { band: 28, duplex: 'FDD', dlStart: 9210, dlEnd: 9659, fDlOffset: 758, ulStart: 27210, ulEnd: 27659, fUlOffset: 703, name: 'B28 (700 MHz APT)', arName: 'تردد 700 ميجاهرتز عالي التغطية والمدى' },
  { band: 29, duplex: 'SDL', dlStart: 9660, dlEnd: 9769, fDlOffset: 717, name: 'B29 (700 MHz Lower SDL)', arName: 'تردد 700 ميجاهرتز تنزيل فقط' },
  { band: 30, duplex: 'FDD', dlStart: 9770, dlEnd: 9869, fDlOffset: 2350, ulStart: 27670, ulEnd: 27769, fUlOffset: 2305, name: 'B30 (2300 MHz WCS)', arName: 'تردد 2300 ميجاهرتز WCS' },
  { band: 31, duplex: 'FDD', dlStart: 9870, dlEnd: 9919, fDlOffset: 462.5, ulStart: 27760, ulEnd: 27809, fUlOffset: 452.5, name: 'B31 (450 MHz)', arName: 'تردد 450 ميجاهرتز' },
  { band: 32, duplex: 'SDL', dlStart: 9920, dlEnd: 10359, fDlOffset: 1452, name: 'B32 (1500 MHz L-Band SDL)', arName: 'تردد 1500 ميجاهرتز تنزيل مدمج' },
  { band: 34, duplex: 'TDD', dlStart: 36200, dlEnd: 36349, fDlOffset: 2010, name: 'B34 (2000 MHz TDD)', arName: 'تردد 2000 ميجاهرتز TDD' },
  { band: 37, duplex: 'TDD', dlStart: 37550, dlEnd: 37749, fDlOffset: 1910, name: 'B37 (1900 MHz TDD)', arName: 'تردد 1900 ميجاهرتز TDD' },
  { band: 38, duplex: 'TDD', dlStart: 37750, dlEnd: 38249, fDlOffset: 2570, name: 'B38 (2600 MHz TDD)', arName: 'تردد 2600 ميجاهرتز TDD' },
  { band: 39, duplex: 'TDD', dlStart: 38250, dlEnd: 38649, fDlOffset: 1880, name: 'B39 (1900 MHz TDD)', arName: 'تردد 1900 ميجاهرتز TDD' },
  { band: 40, duplex: 'TDD', dlStart: 38650, dlEnd: 39649, fDlOffset: 2300, name: 'B40 (2300 MHz TDD)', arName: 'تردد 2300 ميجاهرتز TDD واسع النطاق' },
  { band: 41, duplex: 'TDD', dlStart: 39650, dlEnd: 41589, fDlOffset: 2496, name: 'B41 (2500 MHz TDD BRS/EBS)', arName: 'تردد 2500 ميجاهرتز TDD فائق السرعة' },
  { band: 42, duplex: 'TDD', dlStart: 41590, dlEnd: 43589, fDlOffset: 3400, name: 'B42 (3500 MHz TDD CBRS)', arName: 'تردد 3500 ميجاهرتز TDD' },
  { band: 43, duplex: 'TDD', dlStart: 43590, dlEnd: 45589, fDlOffset: 3600, name: 'B43 (3700 MHz TDD)', arName: 'تردد 3700 ميجاهرتز TDD' },
  { band: 44, duplex: 'TDD', dlStart: 45590, dlEnd: 46589, fDlOffset: 703, name: 'B44 (700 MHz TDD)', arName: 'تردد 700 ميجاهرتز TDD' },
  { band: 46, duplex: 'TDD', dlStart: 46790, dlEnd: 54539, fDlOffset: 5150, name: 'B46 (5200 MHz LAA)', arName: 'تردد 5200 ميجاهرتز LAA' },
  { band: 47, duplex: 'TDD', dlStart: 54540, dlEnd: 55239, fDlOffset: 5855, name: 'B47 (5900 MHz V2X)', arName: 'تردد 5900 ميجاهرتز V2X' },
  { band: 48, duplex: 'TDD', dlStart: 55240, dlEnd: 56739, fDlOffset: 3550, name: 'B48 (3500 MHz CBRS USA)', arName: 'تردد 3500 ميجاهرتز CBRS' },
  { band: 50, duplex: 'TDD', dlStart: 58240, dlEnd: 59089, fDlOffset: 1432, name: 'B50 (1500 MHz TDD)', arName: 'تردد 1500 ميجاهرتز TDD' },
  { band: 51, duplex: 'TDD', dlStart: 59090, dlEnd: 59139, fDlOffset: 1427, name: 'B51 (1500 MHz TDD)', arName: 'تردد 1500 ميجاهرتز TDD' },
  { band: 52, duplex: 'TDD', dlStart: 59140, dlEnd: 60139, fDlOffset: 3300, name: 'B52 (3300 MHz TDD)', arName: 'تردد 3300 ميجاهرتز TDD' },
  { band: 53, duplex: 'TDD', dlStart: 60140, dlEnd: 60254, fDlOffset: 2483.5, name: 'B53 (2500 MHz TDD)', arName: 'تردد 2500 ميجاهرتز TDD' },
  { band: 66, duplex: 'FDD', dlStart: 66436, dlEnd: 67335, fDlOffset: 2110, ulStart: 131972, ulEnd: 132671, fUlOffset: 1710, name: 'B66 (Extended AWS)', arName: 'تردد Extended AWS' },
];

interface NrArfcnRange {
  band: number;
  duplex: 'FDD' | 'TDD';
  start: number;
  end: number;
  name: string;
  arName: string;
}

// 3GPP TS 38.104 Table 5.4.2.1-1 (NR-ARFCN Global frequency raster)
const NR_ARFCN_TABLE: NrArfcnRange[] = [
  { band: 78, duplex: 'TDD', start: 620000, end: 653333, name: 'N78 (3500 MHz Sub-6 NR)', arName: '5G الجيل الخامس - تردد 3500 Sub-6 الرئيسي' },
  { band: 77, duplex: 'TDD', start: 620000, end: 680000, name: 'N77 (3700 MHz C-Band NR)', arName: '5G الجيل الخامس - تردد 3700 C-Band' },
  { band: 79, duplex: 'TDD', start: 693334, end: 733333, name: 'N79 (4700 MHz NR)', arName: '5G الجيل الخامس - تردد 4700' },
  { band: 1, duplex: 'FDD', start: 422000, end: 434000, name: 'N1 (2100 MHz NR)', arName: '5G الجيل الخامس - تردد 2100' },
  { band: 2, duplex: 'FDD', start: 386000, end: 398000, name: 'N2 (1900 MHz NR)', arName: '5G الجيل الخامس - تردد 1900' },
  { band: 3, duplex: 'FDD', start: 361000, end: 376000, name: 'N3 (1800 MHz NR)', arName: '5G الجيل الخامس - تردد 1800' },
  { band: 5, duplex: 'FDD', start: 173800, end: 178800, name: 'N5 (850 MHz NR)', arName: '5G الجيل الخامس - تردد 850' },
  { band: 7, duplex: 'FDD', start: 524000, end: 538000, name: 'N7 (2600 MHz NR)', arName: '5G الجيل الخامس - تردد 2600' },
  { band: 8, duplex: 'FDD', start: 185000, end: 192000, name: 'N8 (900 MHz NR)', arName: '5G الجيل الخامس - تردد 900' },
  { band: 12, duplex: 'FDD', start: 145800, end: 149200, name: 'N12 (700 MHz NR)', arName: '5G الجيل الخامس - تردد 700' },
  { band: 28, duplex: 'FDD', start: 151600, end: 160600, name: 'N28 (700 MHz APT NR)', arName: '5G الجيل الخامس - تردد 700 المنخفض' },
  { band: 20, duplex: 'FDD', start: 158200, end: 164200, name: 'N20 (800 MHz NR)', arName: '5G الجيل الخامس - تردد 800' },
  { band: 38, duplex: 'TDD', start: 514000, end: 524000, name: 'N38 (2600 MHz TDD NR)', arName: '5G الجيل الخامس - تردد 2600 TDD' },
  { band: 40, duplex: 'TDD', start: 460000, end: 480000, name: 'N40 (2300 MHz TDD NR)', arName: '5G الجيل الخامس - تردد 2300 TDD' },
  { band: 41, duplex: 'TDD', start: 499200, end: 537999, name: 'N41 (2500 MHz TDD NR)', arName: '5G الجيل الخامس - تردد 2500 TDD' },
  { band: 66, duplex: 'FDD', start: 422000, end: 440000, name: 'N66 (AWS NR)', arName: '5G الجيل الخامس - تردد AWS' },
  { band: 71, duplex: 'FDD', start: 123400, end: 130400, name: 'N71 (600 MHz NR)', arName: '5G الجيل الخامس - تردد 600' },
];

/**
 * Decodes LTE EARFCN (>= 0, including EARFCN 0 = B1 2110.0 MHz) and 5G NR-ARFCN per 3GPP.
 */
export function decodeEarfcn(arfcnInput: number | string): ArfcnDetails | null {
  const arfcnNum =
    typeof arfcnInput === 'number'
      ? arfcnInput
      : parseInt(String(arfcnInput ?? '').trim(), 10);

  if (!Number.isFinite(arfcnNum) || arfcnNum < 0) {
    return null;
  }

  // 1. 4G LTE EARFCN (0..99999 plus B66 UL 131972..132671)
  if (arfcnNum < 100000 || (arfcnNum >= 131972 && arfcnNum <= 132671)) {
    for (const r of LTE_EARFCN_TABLE) {
      if (arfcnNum >= r.dlStart && arfcnNum <= r.dlEnd) {
        const dlFreqMhz = Math.round((r.fDlOffset + 0.1 * (arfcnNum - r.dlStart)) * 10) / 10;
        let ulFreqMhz: number | undefined;
        if (r.ulStart !== undefined && r.fUlOffset !== undefined) {
          const ulChannel = r.ulStart + (arfcnNum - r.dlStart);
          ulFreqMhz = Math.round((r.fUlOffset + 0.1 * (ulChannel - r.ulStart)) * 10) / 10;
        }
        return {
          band: String(r.band),
          bandNumber: r.band,
          generation: '4G',
          duplex: r.duplex,
          dlFreqMhz,
          ulFreqMhz,
          description: r.name,
          arabicDescription: r.arName,
        };
      }
      if (
        r.ulStart !== undefined &&
        r.ulEnd !== undefined &&
        r.fUlOffset !== undefined &&
        arfcnNum >= r.ulStart &&
        arfcnNum <= r.ulEnd
      ) {
        const ulFreqMhz = Math.round((r.fUlOffset + 0.1 * (arfcnNum - r.ulStart)) * 10) / 10;
        const dlChannel = r.dlStart + (arfcnNum - r.ulStart);
        const dlFreqMhz = Math.round((r.fDlOffset + 0.1 * (dlChannel - r.dlStart)) * 10) / 10;
        return {
          band: String(r.band),
          bandNumber: r.band,
          generation: '4G',
          duplex: r.duplex,
          dlFreqMhz,
          ulFreqMhz,
          description: r.name,
          arabicDescription: r.arName,
        };
      }
    }
  }

  // 2. 5G NR-ARFCN (>= 100000)
  for (const nr of NR_ARFCN_TABLE) {
    if (arfcnNum >= nr.start && arfcnNum <= nr.end) {
      const freqMhz =
        arfcnNum < 600000
          ? Math.round(arfcnNum * 0.005 * 10) / 10
          : Math.round((3000 + (arfcnNum - 600000) * 0.015) * 10) / 10;

      return {
        band: `N${nr.band}`,
        bandNumber: nr.band,
        generation: '5G',
        duplex: nr.duplex,
        dlFreqMhz: freqMhz,
        // Never set FDD ulFreqMhz equal to dlFreqMhz
        ulFreqMhz: undefined,
        description: nr.name,
        arabicDescription: nr.arName,
      };
    }
  }

  return null;
}

/** Alias kept for compatibility with Wave 1 callers */
export function getArfcnDetails(arfcnNum: number): ArfcnDetails | null {
  return decodeEarfcn(arfcnNum);
}

export function arfcnToBand(arfcnNum: number): string {
  const details = decodeEarfcn(arfcnNum);
  return details ? details.band : '';
}

// ============================================================================
// 3. 3GPP TS 36.213 MCS / QAM / TBS Tables (64QAM Cat 6 & 256QAM)
// ============================================================================

export type McsDirection = 'dl' | 'ul';
export type MaxDlModulation = '64QAM' | '256QAM';

export interface McsAnalysis {
  mcs: number;
  qam: 'QPSK' | '16QAM' | '64QAM' | '256QAM' | '-';
  bitsPerSymbol: number;
  tbsIndex: number; // -1 when invalid or reserved (Retransmission)
  codeRate: number;
  spectralEfficiency: number;
  maxThroughput20Mhz2x2: number;
  maxThroughput20Mhz4x4: number;
  color: string;
  bg: string;
  badgeClass: string;
  retransmission: boolean;
  description: string;
}

interface McsRow {
  qam: 'QPSK' | '16QAM' | '64QAM' | '256QAM';
  qm: number;
  itbs: number; // -1 for reserved retransmission TBS
  eff: number;
  rate: number;
  retrans?: boolean;
}

// 3GPP TS 36.213 Table 7.1.7.1-1 (64QAM Downlink — Huawei B525s-65a Cat 6)
// MCS 28-31 treated cleanly: 28 is max 64QAM TBS 26 or reserved retransmission when marked;
// per 3GPP TS 36.213, 29-31 are reserved retransmissions (28-31 in 256QAM table).
const MCS_64QAM_DL_TABLE: McsRow[] = [
  { qam: 'QPSK', qm: 2, itbs: 0, eff: 0.23, rate: 0.12 },
  { qam: 'QPSK', qm: 2, itbs: 1, eff: 0.31, rate: 0.15 },
  { qam: 'QPSK', qm: 2, itbs: 2, eff: 0.38, rate: 0.19 },
  { qam: 'QPSK', qm: 2, itbs: 3, eff: 0.49, rate: 0.25 },
  { qam: 'QPSK', qm: 2, itbs: 4, eff: 0.60, rate: 0.30 },
  { qam: 'QPSK', qm: 2, itbs: 5, eff: 0.74, rate: 0.37 },
  { qam: 'QPSK', qm: 2, itbs: 6, eff: 0.88, rate: 0.44 },
  { qam: 'QPSK', qm: 2, itbs: 7, eff: 1.03, rate: 0.51 },
  { qam: 'QPSK', qm: 2, itbs: 8, eff: 1.18, rate: 0.59 },
  { qam: 'QPSK', qm: 2, itbs: 9, eff: 1.33, rate: 0.66 },
  { qam: '16QAM', qm: 4, itbs: 9, eff: 1.33, rate: 0.33 },
  { qam: '16QAM', qm: 4, itbs: 10, eff: 1.48, rate: 0.37 },
  { qam: '16QAM', qm: 4, itbs: 11, eff: 1.70, rate: 0.42 },
  { qam: '16QAM', qm: 4, itbs: 12, eff: 1.91, rate: 0.48 },
  { qam: '16QAM', qm: 4, itbs: 13, eff: 2.16, rate: 0.54 },
  { qam: '16QAM', qm: 4, itbs: 14, eff: 2.41, rate: 0.60 },
  { qam: '16QAM', qm: 4, itbs: 15, eff: 2.57, rate: 0.64 },
  { qam: '64QAM', qm: 6, itbs: 15, eff: 2.57, rate: 0.43 },
  { qam: '64QAM', qm: 6, itbs: 16, eff: 2.73, rate: 0.46 },
  { qam: '64QAM', qm: 6, itbs: 17, eff: 3.03, rate: 0.51 },
  { qam: '64QAM', qm: 6, itbs: 18, eff: 3.32, rate: 0.56 },
  { qam: '64QAM', qm: 6, itbs: 19, eff: 3.61, rate: 0.61 },
  { qam: '64QAM', qm: 6, itbs: 20, eff: 3.90, rate: 0.65 },
  { qam: '64QAM', qm: 6, itbs: 21, eff: 4.21, rate: 0.70 },
  { qam: '64QAM', qm: 6, itbs: 22, eff: 4.52, rate: 0.75 },
  { qam: '64QAM', qm: 6, itbs: 23, eff: 4.82, rate: 0.80 },
  { qam: '64QAM', qm: 6, itbs: 24, eff: 5.12, rate: 0.85 },
  { qam: '64QAM', qm: 6, itbs: 25, eff: 5.33, rate: 0.89 },
  { qam: '64QAM', qm: 6, itbs: -1, eff: 0, rate: 0, retrans: true },
  { qam: 'QPSK', qm: 2, itbs: -1, eff: 0, rate: 0, retrans: true },
  { qam: '16QAM', qm: 4, itbs: -1, eff: 0, rate: 0, retrans: true },
  { qam: '64QAM', qm: 6, itbs: -1, eff: 0, rate: 0, retrans: true },
];

// 3GPP TS 36.213 Table 8.6.1-1 (Uplink MCS — QPSK 0-10, 16QAM 11-20, 64QAM 21-27, Retrans 28-31)
const MCS_UL_TABLE: McsRow[] = [
  { qam: 'QPSK', qm: 2, itbs: 0, eff: 0.23, rate: 0.12 },
  { qam: 'QPSK', qm: 2, itbs: 1, eff: 0.31, rate: 0.15 },
  { qam: 'QPSK', qm: 2, itbs: 2, eff: 0.38, rate: 0.19 },
  { qam: 'QPSK', qm: 2, itbs: 3, eff: 0.49, rate: 0.25 },
  { qam: 'QPSK', qm: 2, itbs: 4, eff: 0.60, rate: 0.30 },
  { qam: 'QPSK', qm: 2, itbs: 5, eff: 0.74, rate: 0.37 },
  { qam: 'QPSK', qm: 2, itbs: 6, eff: 0.88, rate: 0.44 },
  { qam: 'QPSK', qm: 2, itbs: 7, eff: 1.03, rate: 0.51 },
  { qam: 'QPSK', qm: 2, itbs: 8, eff: 1.18, rate: 0.59 },
  { qam: 'QPSK', qm: 2, itbs: 9, eff: 1.33, rate: 0.66 },
  { qam: 'QPSK', qm: 2, itbs: 10, eff: 1.48, rate: 0.74 },
  { qam: '16QAM', qm: 4, itbs: 10, eff: 1.48, rate: 0.37 },
  { qam: '16QAM', qm: 4, itbs: 11, eff: 1.70, rate: 0.42 },
  { qam: '16QAM', qm: 4, itbs: 12, eff: 1.91, rate: 0.48 },
  { qam: '16QAM', qm: 4, itbs: 13, eff: 2.16, rate: 0.54 },
  { qam: '16QAM', qm: 4, itbs: 14, eff: 2.41, rate: 0.60 },
  { qam: '16QAM', qm: 4, itbs: 15, eff: 2.57, rate: 0.64 },
  { qam: '16QAM', qm: 4, itbs: 16, eff: 2.73, rate: 0.68 },
  { qam: '16QAM', qm: 4, itbs: 17, eff: 3.03, rate: 0.76 },
  { qam: '16QAM', qm: 4, itbs: 18, eff: 3.32, rate: 0.83 },
  { qam: '16QAM', qm: 4, itbs: 19, eff: 3.61, rate: 0.90 },
  { qam: '64QAM', qm: 6, itbs: 19, eff: 3.61, rate: 0.60 },
  { qam: '64QAM', qm: 6, itbs: 20, eff: 3.90, rate: 0.65 },
  { qam: '64QAM', qm: 6, itbs: 21, eff: 4.21, rate: 0.70 },
  { qam: '64QAM', qm: 6, itbs: 22, eff: 4.52, rate: 0.75 },
  { qam: '64QAM', qm: 6, itbs: 23, eff: 4.82, rate: 0.80 },
  { qam: '64QAM', qm: 6, itbs: 24, eff: 5.12, rate: 0.85 },
  { qam: '64QAM', qm: 6, itbs: 25, eff: 5.33, rate: 0.89 },
  { qam: '64QAM', qm: 6, itbs: -1, eff: 0, rate: 0, retrans: true },
  { qam: 'QPSK', qm: 2, itbs: -1, eff: 0, rate: 0, retrans: true },
  { qam: '16QAM', qm: 4, itbs: -1, eff: 0, rate: 0, retrans: true },
  { qam: '64QAM', qm: 6, itbs: -1, eff: 0, rate: 0, retrans: true },
];

// 3GPP TS 36.213 Table 7.1.7.1-2 (256QAM Downlink — Cat 11+ / 5G CPE)
const MCS_256QAM_DL_TABLE: McsRow[] = [
  { qam: 'QPSK', qm: 2, itbs: 0, eff: 0.23, rate: 0.12 },
  { qam: 'QPSK', qm: 2, itbs: 2, eff: 0.38, rate: 0.19 },
  { qam: 'QPSK', qm: 2, itbs: 4, eff: 0.60, rate: 0.30 },
  { qam: 'QPSK', qm: 2, itbs: 6, eff: 0.88, rate: 0.44 },
  { qam: 'QPSK', qm: 2, itbs: 8, eff: 1.18, rate: 0.59 },
  { qam: '16QAM', qm: 4, itbs: 10, eff: 1.48, rate: 0.37 },
  { qam: '16QAM', qm: 4, itbs: 11, eff: 1.70, rate: 0.42 },
  { qam: '16QAM', qm: 4, itbs: 12, eff: 1.91, rate: 0.48 },
  { qam: '16QAM', qm: 4, itbs: 13, eff: 2.16, rate: 0.54 },
  { qam: '16QAM', qm: 4, itbs: 14, eff: 2.41, rate: 0.60 },
  { qam: '16QAM', qm: 4, itbs: 15, eff: 2.57, rate: 0.64 },
  { qam: '64QAM', qm: 6, itbs: 16, eff: 2.73, rate: 0.46 },
  { qam: '64QAM', qm: 6, itbs: 17, eff: 3.03, rate: 0.51 },
  { qam: '64QAM', qm: 6, itbs: 18, eff: 3.32, rate: 0.56 },
  { qam: '64QAM', qm: 6, itbs: 19, eff: 3.61, rate: 0.61 },
  { qam: '64QAM', qm: 6, itbs: 20, eff: 3.90, rate: 0.65 },
  { qam: '64QAM', qm: 6, itbs: 21, eff: 4.21, rate: 0.70 },
  { qam: '64QAM', qm: 6, itbs: 22, eff: 4.52, rate: 0.75 },
  { qam: '64QAM', qm: 6, itbs: 23, eff: 4.82, rate: 0.80 },
  { qam: '64QAM', qm: 6, itbs: 24, eff: 5.12, rate: 0.85 },
  { qam: '256QAM', qm: 8, itbs: 25, eff: 5.55, rate: 0.69 },
  { qam: '256QAM', qm: 8, itbs: 27, eff: 5.95, rate: 0.74 },
  { qam: '256QAM', qm: 8, itbs: 28, eff: 6.23, rate: 0.78 },
  { qam: '256QAM', qm: 8, itbs: 29, eff: 6.59, rate: 0.82 },
  { qam: '256QAM', qm: 8, itbs: 30, eff: 6.91, rate: 0.86 },
  { qam: '256QAM', qm: 8, itbs: 31, eff: 7.16, rate: 0.89 },
  { qam: '256QAM', qm: 8, itbs: 32, eff: 7.41, rate: 0.93 },
  { qam: '256QAM', qm: 8, itbs: 33, eff: 7.55, rate: 0.95 },
  // Retransmissions (reserved TBS per 3GPP TS 36.213 Table 7.1.7.1-2)
  { qam: 'QPSK', qm: 2, itbs: -1, eff: 0, rate: 0, retrans: true },
  { qam: '16QAM', qm: 4, itbs: -1, eff: 0, rate: 0, retrans: true },
  { qam: '64QAM', qm: 6, itbs: -1, eff: 0, rate: 0, retrans: true },
  { qam: '256QAM', qm: 8, itbs: -1, eff: 0, rate: 0, retrans: true },
];

/**
 * Analyzes an LTE MCS index per 3GPP TS 36.213.
 * Uses 64QAM table for B525s-65a Cat 6 (`maxDlModulation === '64QAM'`) and UL,
 * and 256QAM table only when `direction === 'dl' && maxDlModulation === '256QAM'`.
 */
export function analyzeMcs(
  mcsInput: number | string,
  direction: McsDirection = 'dl',
  maxDlModulation: MaxDlModulation = '64QAM'
): McsAnalysis {
  const mcs =
    typeof mcsInput === 'number'
      ? Math.trunc(mcsInput)
      : parseInt(String(mcsInput ?? '').trim(), 10);

  if (!Number.isFinite(mcs) || mcs < 0 || mcs > 31) {
    return {
      mcs: -1,
      qam: '-',
      bitsPerSymbol: 0,
      tbsIndex: -1,
      codeRate: 0,
      spectralEfficiency: 0,
      maxThroughput20Mhz2x2: 0,
      maxThroughput20Mhz4x4: 0,
      color: '#94a3b8',
      bg: 'bg-slate-800 text-slate-400 border-slate-700',
      badgeClass: 'bg-slate-800 text-slate-400 border-slate-700',
      retransmission: false,
      description: 'غير متوفر',
    };
  }

  const table =
    direction === 'ul'
      ? MCS_UL_TABLE
      : maxDlModulation === '256QAM'
        ? MCS_256QAM_DL_TABLE
        : MCS_64QAM_DL_TABLE;

  const item = table[mcs];
  const isRetrans = Boolean(item.retrans);

  let color = '#f97316';
  let bg = 'bg-orange-950/80 text-orange-400 border-orange-500/40';
  let badgeClass = 'bg-orange-950/80 text-orange-400 border-orange-500/40';

  if (isRetrans) {
    color = '#94a3b8';
    bg = 'bg-slate-800/90 text-slate-300 border-slate-600/50';
    badgeClass = 'bg-slate-800/90 text-slate-300 border-slate-600/50';
  } else if (item.qam === '256QAM') {
    color = '#10b981';
    bg = 'bg-emerald-950/80 text-emerald-400 border-emerald-500/40';
    badgeClass = 'bg-emerald-950/80 text-emerald-400 border-emerald-500/40 shadow-emerald-950 shadow-sm';
  } else if (item.qam === '64QAM') {
    color = '#22c55e';
    bg = 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40';
    badgeClass = 'bg-emerald-950/70 text-emerald-300 border-emerald-500/40';
  } else if (item.qam === '16QAM') {
    color = '#eab308';
    bg = 'bg-yellow-950/80 text-yellow-400 border-yellow-500/40';
    badgeClass = 'bg-yellow-950/80 text-yellow-400 border-yellow-500/40';
  }

  const throughput2x2 = isRetrans ? 0 : Math.round(13.44 * item.qm * item.rate * 2);
  const throughput4x4 = isRetrans ? 0 : Math.round(13.44 * item.qm * item.rate * 4);

  return {
    mcs,
    qam: item.qam,
    bitsPerSymbol: item.qm,
    tbsIndex: item.itbs,
    codeRate: item.rate,
    spectralEfficiency: item.eff,
    maxThroughput20Mhz2x2: throughput2x2,
    maxThroughput20Mhz4x4: throughput4x4,
    color,
    bg,
    badgeClass,
    retransmission: isRetrans,
    description: isRetrans
      ? `إعادة إرسال (${item.qam} - Retransmission / TBS محجوز)`
      : `${item.qam} (${item.qm} bits/sym, TBS ${item.itbs})`,
  };
}

export function calcQam(
  mcsStr: string,
  direction: McsDirection = 'dl',
  maxDlModulation: MaxDlModulation = '64QAM'
): { qam: string; tbs: string; color: string; bg: string; retransmission: boolean } {
  const analysis = analyzeMcs(mcsStr, direction, maxDlModulation);
  return {
    qam: analysis.retransmission ? `${analysis.qam} (Retx)` : analysis.qam,
    tbs: analysis.retransmission ? 'Reserved' : analysis.tbsIndex >= 0 ? String(analysis.tbsIndex) : '-',
    color: analysis.color,
    bg: analysis.bg,
    retransmission: analysis.retransmission,
  };
}

// ============================================================================
// 4. Tower Cell Decoder (eNodeB / gNodeB / Sector / PCI — 3GPP TS 36.401 & 38.413)
// ============================================================================

export interface TowerDetails {
  eci: number;              // E-UTRAN Cell Identifier (28-bit) or NR NCI (36-bit)
  eciHex: string;           // e.g. "0x0246C143"
  enodebId: number;         // Macro eNodeB ID (20-bit: eci >> 8) or gNodeB ID for 5G SA
  enodebHex: string;
  sectorId: number;         // Sector / Local Cell ID (8-bit: eci & 0xFF)
  sectorHex: string;
  pci: number | null;       // Valid PCI (0..503 LTE, 0..1007 5G), or null when missing
  pss: number | null;       // pci % 3 when pci is present
  sss: number | null;       // Math.floor(pci / 3) when pci is present
  is5g: boolean;
  tac?: string;
  tacHex?: string;
  plmn?: string;
  cellMapperUrl: string;
}

/**
 * Decodes Huawei `<cell_id>` strictly as Base-10 unless explicitly prefixed with `0x`
 * or containing hexadecimal letters `[a-fA-F]`.
 * Example: `'38192451'` -> `enodebId = 149189`, `sectorId = 67`.
 */
export function decodeTowerCell(
  cellIdInput: string | number,
  pciInput?: string | number | null,
  tacInput?: string | number,
  plmnInput?: string,
  is5g?: boolean
): TowerDetails;
export function decodeTowerCell(
  cellIdInput: string | number,
  pciInput?: string | number | null,
  plmnInput?: string,
  is5g?: boolean
): TowerDetails;
export function decodeTowerCell(
  cellIdInput: string | number,
  pciInput?: string | number | null,
  arg3?: string | number,
  arg4?: string | boolean,
  arg5?: boolean
): TowerDetails {
  let tacInput: string | number | undefined;
  let plmnInput: string | undefined;
  let is5g = false;

  if (typeof arg4 === 'boolean') {
    // Called as decodeTowerCell(cellId, pci, plmn?, is5g)
    plmnInput = arg3 !== undefined ? String(arg3) : undefined;
    is5g = arg4;
  } else if (typeof arg4 === 'string') {
    // Called as decodeTowerCell(cellId, pci, tac, plmn, is5g?)
    tacInput = arg3;
    plmnInput = arg4;
    is5g = Boolean(arg5);
  } else if (arg3 !== undefined) {
    // 3-arg call: disambiguate PLMN (known carrier or 5-6 digits starting with valid MCC) vs TAC
    const str3 = String(arg3).trim();
    const digits3 = str3.replace(/[^\d]/g, '');
    if (CARRIERS[digits3]) {
      plmnInput = digits3;
    } else {
      tacInput = str3;
    }
    is5g = Boolean(arg5);
  }

  const rawStr = String(cellIdInput ?? '').trim();
  let eciBig = 0n;
  if (rawStr) {
    try {
      if (/^0x[0-9a-fA-F]+$/.test(rawStr)) {
        eciBig = BigInt(rawStr);
      } else if (/[a-fA-F]/.test(rawStr) && /^[0-9a-fA-F]+$/.test(rawStr)) {
        eciBig = BigInt('0x' + rawStr);
      } else if (/^\d+$/.test(rawStr)) {
        eciBig = BigInt(rawStr);
      } else {
        const parsedDec = parseInt(rawStr, 10);
        if (Number.isFinite(parsedDec) && parsedDec > 0) {
          eciBig = BigInt(parsedDec);
        }
      }
    } catch {
      eciBig = 0n;
    }
  }

  const eci = Number(eciBig);
  // LTE 28-bit ECI: 20-bit eNodeB + 8-bit sector; 5G NR 36-bit NCI: default 22-bit gNodeB + 14-bit sector
  const useNrSplit = is5g || eciBig > 0x0fffffffn;
  const enodebId = useNrSplit ? Number(eciBig >> 14n) : Number(eciBig >> 8n);
  const sectorId = useNrSplit ? Number(eciBig & 0x3fffn) : Number(eciBig & 0xffn);

  // Distinguish valid PCI = 0 from missing PCI
  let pci: number | null = null;
  if (pciInput !== undefined && pciInput !== null) {
    const pciStr = String(pciInput).trim();
    if (pciStr !== '' && /^-?\d+$/.test(pciStr)) {
      const parsedPci = parseInt(pciStr, 10);
      const maxPci = is5g ? 1007 : 503;
      if (Number.isFinite(parsedPci) && parsedPci >= 0 && parsedPci <= maxPci) {
        pci = parsedPci;
      }
    }
  }

  const pss = pci !== null ? pci % 3 : null;
  const sss = pci !== null ? Math.floor(pci / 3) : null;

  const tacStr = tacInput !== undefined && tacInput !== null ? String(tacInput).trim() : '';
  let tacHex = '';
  if (tacStr) {
    const tacNum = parseInt(tacStr, 10);
    if (Number.isFinite(tacNum) && tacNum >= 0) {
      tacHex = '0x' + tacNum.toString(16).toUpperCase();
    }
  }

  const cleanPlmn = (plmnInput || '').replace(/[^\d]/g, '');
  let cellMapperUrl = 'https://www.cellmapper.net/';
  if (enodebId > 0 && cleanPlmn.length >= 5) {
    const mcc = cleanPlmn.slice(0, 3);
    const mnc = cleanPlmn.slice(3);
    const ratType = is5g ? 'NR' : 'LTE';
    cellMapperUrl = `https://www.cellmapper.net/map?MCC=${mcc}&MNC=${mnc}&type=${ratType}&tower=${enodebId}`;
  }

  return {
    eci,
    eciHex: '0x' + eciBig.toString(16).toUpperCase().padStart(8, '0'),
    enodebId,
    enodebHex: '0x' + enodebId.toString(16).toUpperCase(),
    sectorId,
    sectorHex: '0x' + sectorId.toString(16).toUpperCase().padStart(2, '0'),
    pci,
    pss,
    sss,
    is5g,
    tac: tacStr || undefined,
    tacHex: tacHex || undefined,
    plmn: cleanPlmn || undefined,
    cellMapperUrl,
  };
}

// ============================================================================
// 5. MENA Carriers Database (MCC + MNC)
// ============================================================================

export const CARRIERS: Record<string, { name: string; country: string; flag: string }> = {
  // العراق
  '41805': { name: 'Asiacell (آسيا سيل)', country: 'العراق', flag: '🇮🇶' },
  '41820': { name: 'Zain Iraq (زين العراق)', country: 'العراق', flag: '🇮🇶' },
  '41840': { name: 'Korek Telecom (كورك)', country: 'العراق', flag: '🇮🇶' },

  // المملكة العربية السعودية
  '42001': { name: 'STC (الاتصالات السعودية)', country: 'السعودية', flag: '🇸🇦' },
  '42003': { name: 'Mobily (موبايلي)', country: 'السعودية', flag: '🇸🇦' },
  '42004': { name: 'Zain KSA (زين السعودية)', country: 'السعودية', flag: '🇸🇦' },
  '42005': { name: 'Virgin Mobile (فيرجن)', country: 'السعودية', flag: '🇸🇦' },
  '42006': { name: 'Lebara (ليبارا)', country: 'السعودية', flag: '🇸🇦' },
  '42007': { name: 'Red Bull Mobile', country: 'السعودية', flag: '🇸🇦' },
  '42021': { name: 'Salam Telecom (سلام)', country: 'السعودية', flag: '🇸🇦' },

  // الإمارات العربية المتحدة
  '42402': { name: 'Etisalat (اتصالات e&)', country: 'الإمارات', flag: '🇦🇪' },
  '42403': { name: 'du (دو)', country: 'الإمارات', flag: '🇦🇪' },

  // الكويت
  '41901': { name: 'Zain Kuwait (زين الكويت)', country: 'الكويت', flag: '🇰🇼' },
  '41902': { name: 'stc Kuwait (إس تي سي الكويت)', country: 'الكويت', flag: '🇰🇼' },
  '41903': { name: 'Ooredoo Kuwait (أوريدو الكويت)', country: 'الكويت', flag: '🇰🇼' },

  // قطر
  '42701': { name: 'Ooredoo Qatar (أوريدو قطر)', country: 'قطر', flag: '🇶🇦' },
  '42702': { name: 'Vodafone Qatar (فودافون قطر)', country: 'قطر', flag: '🇶🇦' },

  // البحرين
  '42601': { name: 'Batelco (بتلكو)', country: 'البحرين', flag: '🇧🇭' },
  '42602': { name: 'stc Bahrain (إس تي سي البحرين)', country: 'البحرين', flag: '🇧🇭' },
  '42604': { name: 'Zain Bahrain (زين البحرين)', country: 'البحرين', flag: '🇧🇭' },

  // سلطنة عُمان
  '42202': { name: 'Omantel (عمانتل)', country: 'عُمان', flag: '🇴🇲' },
  '42203': { name: 'Ooredoo Oman (أوريدو عُمان)', country: 'عُمان', flag: '🇴🇲' },
  '42204': { name: 'Vodafone Oman (فودافون عُمان)', country: 'عُمان', flag: '🇴🇲' },

  // الأردن
  '41601': { name: 'Zain Jordan (زين الأردن)', country: 'الأردن', flag: '🇯🇴' },
  '41602': { name: 'Umniah (أمنية)', country: 'الأردن', flag: '🇯🇴' },
  '41677': { name: 'Orange Jordan (أورنج الأردن)', country: 'الأردن', flag: '🇯🇴' },

  // مصر
  '60201': { name: 'Vodafone Egypt (فودافون مصر)', country: 'مصر', flag: '🇪🇬' },
  '60202': { name: 'Orange Egypt (أورنج مصر)', country: 'مصر', flag: '🇪🇬' },
  '60203': { name: 'Etisalat Egypt (اتصالات مصر)', country: 'مصر', flag: '🇪🇬' },
  '60204': { name: 'WE (المصرية للاتصالات)', country: 'مصر', flag: '🇪🇬' },
};

export function getCarrierInfo(mcc_mnc: string): { name: string; country: string; flag: string } | null {
  if (!mcc_mnc) return null;
  const clean = mcc_mnc.replace(/[^\d]/g, '');
  return CARRIERS[clean] || null;
}

// ============================================================================
// 6. Safe UCS-2 Hex Decoder for SMS / USSD
// ============================================================================

function isExpectedUcs2CodeUnit(code: number): boolean {
  if (code === 0x09 || code === 0x0a || code === 0x0d) return true;
  if (code >= 0x0020 && code <= 0x007e) return true; // Printable ASCII
  if (code >= 0x00a0 && code <= 0x024f) return true; // Latin-1 / Extended
  if (code >= 0x0600 && code <= 0x06ff) return true; // Arabic
  if (code >= 0x0750 && code <= 0x077f) return true; // Arabic Supplement
  if (code >= 0x2000 && code <= 0x206f) return true; // General punctuation & RTL marks
  if (code >= 0xfb50 && code <= 0xfdff) return true; // Arabic Presentation Forms-A
  if (code >= 0xfe70 && code <= 0xfeff) return true; // Arabic Presentation Forms-B
  return false;
}

function isArabicOrNonAsciiTextUnit(code: number): boolean {
  if (code >= 0x0600 && code <= 0x06ff) return true;
  if (code >= 0x0750 && code <= 0x077f) return true;
  if (code >= 0x00a0 && code <= 0x024f) return true;
  if (code >= 0xfb50 && code <= 0xfdff) return true;
  if (code >= 0xfe70 && code <= 0xfeff) return true;
  return false;
}

/**
 * Decodes Huawei UCS-2 UTF-16BE hex strings from SMS/USSD responses without
 * mangling plain phone numbers (e.g. `077012345678`), OTPs, or arbitrary hex IDs.
 */
export function decodeUcs2OrText(raw: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (trimmed.length < 4 || trimmed.length % 4 !== 0 || !/^[0-9a-fA-F]+$/.test(trimmed)) {
    return raw;
  }

  const isPureDigits = /^\d+$/.test(trimmed);
  const blockCount = trimmed.length / 4;
  let decoded = '';
  let nonAsciiCount = 0;
  let asciiZeroPrefixCount = 0;

  for (let i = 0; i < trimmed.length; i += 4) {
    const chunk = trimmed.substring(i, i + 4);
    const code = parseInt(chunk, 16);

    // Handle valid UTF-16 surrogate pairs (e.g. emoji)
    if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 8 > trimmed.length) return raw;
      const low = parseInt(trimmed.substring(i + 4, i + 8), 16);
      if (low < 0xdc00 || low > 0xdfff) return raw;
      decoded += String.fromCharCode(code, low);
      nonAsciiCount++;
      i += 4;
      continue;
    }

    if (!isExpectedUcs2CodeUnit(code)) {
      return raw;
    }

    if (isArabicOrNonAsciiTextUnit(code)) {
      nonAsciiCount++;
    } else if (chunk.startsWith('00')) {
      asciiZeroPrefixCount++;
    }

    decoded += String.fromCharCode(code);
  }

  // Pure-decimal strings (like Iraqi phone numbers `077012345678` or PINs) must NEVER be mangled;
  // only accept if every 4-char block is valid Arabic/ASCII UTF-16BE with genuine Arabic characters
  if (isPureDigits) {
    if (blockCount < 2 || nonAsciiCount === 0) {
      return raw;
    }
  } else if (nonAsciiCount === 0 && asciiZeroPrefixCount === 0) {
    return raw;
  }

  return decoded.trim().length > 0 ? decoded : raw;
}
