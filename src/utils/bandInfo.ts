import type { BandItem } from '../api/types';

// ============================================================================
// 1. قاعدة بيانات الترددات الكاملة (3GPP LTE & 5G NR Bands Database)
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
  { id: 'B66', name: 'B66-1700/2100', frequency: 'Extended AWS (DL 2110-2200 / UL 1710-1780)', hexValue: '20000000000000000', type: 'FDD' },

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
  { id: 'B46', name: 'B46-5200', frequency: '5200 MHz LAA License Assisted (5150-5925 MHz)', hexValue: '200000000000', type: 'TDD' },
  { id: 'B47', name: 'B47-5900', frequency: '5900 MHz V2X (5855-5925 MHz)', hexValue: '400000000000', type: 'TDD' },
  { id: 'B48', name: 'B48-3500', frequency: '3500 MHz CBRS USA (3550-3700 MHz)', hexValue: '800000000000', type: 'TDD' },
  { id: 'B50', name: 'B50-1500', frequency: '1500 MHz (1432-1517 MHz)', hexValue: '2000000000000', type: 'TDD' },
  { id: 'B51', name: 'B51-1500', frequency: '1500 MHz (1427-1432 MHz)', hexValue: '4000000000000', type: 'TDD' },
  { id: 'B52', name: 'B52-3300', frequency: '3300 MHz (3300-3400 MHz)', hexValue: '8000000000000', type: 'TDD' },
  { id: 'B53', name: 'B53-2500', frequency: '2500 MHz Globalstar (2483.5-2495 MHz)', hexValue: '10000000000000', type: 'TDD' },

  // --- 5G NR Bands (New Radio - 3GPP TS 38.104) ---
  { id: 'N1', name: 'N1-2100', frequency: '2100 MHz FDD (DL 2110-2170 / UL 1920-1980)', hexValue: '1', type: '5G-NR' },
  { id: 'N3', name: 'N3-1800', frequency: '1800 MHz FDD (DL 1805-1880 / UL 1710-1785)', hexValue: '4', type: '5G-NR' },
  { id: 'N5', name: 'N5-850', frequency: '850 MHz FDD (DL 869-894 / UL 824-849)', hexValue: '10', type: '5G-NR' },
  { id: 'N7', name: 'N7-2600', frequency: '2600 MHz FDD (DL 2620-2690 / UL 2500-2570)', hexValue: '40', type: '5G-NR' },
  { id: 'N8', name: 'N8-900', frequency: '900 MHz FDD (DL 925-960 / UL 880-915)', hexValue: '80', type: '5G-NR' },
  { id: 'N20', name: 'N20-800', frequency: '800 MHz FDD (DL 791-821 / UL 832-862)', hexValue: '80000', type: '5G-NR' },
  { id: 'N28', name: 'N28-700', frequency: '700 MHz APT FDD (DL 758-803 / UL 703-748)', hexValue: '8000000', type: '5G-NR' },
  { id: 'N38', name: 'N38-2600', frequency: '2600 MHz TDD (2570-2620 MHz)', hexValue: '2000000000', type: '5G-NR' },
  { id: 'N40', name: 'N40-2300', frequency: '2300 MHz TDD (2300-2400 MHz)', hexValue: '8000000000', type: '5G-NR' },
  { id: 'N41', name: 'N41-2500', frequency: '2500 MHz TDD BRS/EBS (2496-2690 MHz)', hexValue: '10000000000', type: '5G-NR' },
  { id: 'N77', name: 'N77-3700', frequency: '3700 MHz C-Band TDD (3300-4200 MHz)', hexValue: '20000000000', type: '5G-NR' },
  { id: 'N78', name: 'N78-3500', frequency: '3500 MHz Sub-6 TDD (3300-3800 MHz)', hexValue: '40000000000', type: '5G-NR' },
  { id: 'N79', name: 'N79-4700', frequency: '4700 MHz TDD (4400-5000 MHz)', hexValue: '80000000000', type: '5G-NR' },
];

// أكواد التردد التلقائي الرسمية في فيرموير راوترات هواوي (Huawei Auto Network / Band Bitmasks)
export const AUTO_HEX_LIST = [
  '20800800C5', '7FFFFFFFFFFFFFFF', '1A000000001', '1A000000085',
  '2000000085', '7E2880800D5', '7A0880800D5', '20000800C5',
  '20880800C5', '3E2880800D5', '1A08A0C00DD', '7E2880800D0',
  '1A08A0C00DF', 'A0880800C1', 'A0880800C5', '1A008080085',
  '7A0000800C5', '1A000080085', '1E20A000095', '7E2880E00D5',
  '2000000680380', '3FFFFFFF', '7FFFFFFF'
];

// فك تشفير كود Hex إلى قائمة أسماء الترددات الحقيقية
export function parseBandFromHex(bandHex: string): string[] {
  if (!bandHex) return [];
  const cleanHex = bandHex.replace(/^0x/i, '').toUpperCase();
  if (AUTO_HEX_LIST.includes(cleanHex) || cleanHex.startsWith('7FFFFFFF')) {
    return ['Auto (تلقائي شامل)'];
  }
  const activeBands: string[] = [];
  try {
    const bandValue = BigInt('0x' + cleanHex);
    for (const band of LTE_BANDS) {
      if (band.type === '5G-NR') continue; // Don't duplicate 4G bits
      const bv = BigInt('0x' + band.hexValue.replace(/^0x/i, ''));
      if ((bandValue & bv) === bv) {
        activeBands.push(band.name);
      }
    }
  } catch { /* ignore */ }
  return activeBands;
}

// فك تشفير وتسمية التردد المدمج بشكل نصي واضح مثل: B1 + B3 + B28
export function decodeLteBand(hexStr: string): string {
  if (!hexStr) return '';
  const cleanHex = hexStr.replace(/^0x/i, '').toUpperCase();
  if (AUTO_HEX_LIST.includes(cleanHex) || cleanHex.startsWith('7FFFFFFF')) {
    return 'تلقائي (جميع الترددات)';
  }
  try {
    const val = BigInt('0x' + cleanHex);
    const matchedBands: string[] = [];
    for (let x = 0; x < 90; x++) {
      const bitMask = BigInt(1) << BigInt(x);
      if ((val & bitMask) !== BigInt(0)) {
        matchedBands.push(`B${x + 1}`);
      }
    }
    return matchedBands.length > 0 ? matchedBands.join(' + ') : cleanHex;
  } catch {
    return hexStr;
  }
}

// استخراج الترددات الفردية كـ Hex من كود LTEBand المجمع
export function extractBandsFromHex(hexStr: string): string[] {
  if (!hexStr) return [];
  const cleanHex = hexStr.replace(/^0x/i, '').toUpperCase();
  if (AUTO_HEX_LIST.includes(cleanHex) || cleanHex.startsWith('7FFFFFFF')) {
    return [];
  }
  const result: string[] = [];
  try {
    const val = BigInt('0x' + cleanHex);
    for (let x = 0; x < 90; x++) {
      const bitMask = BigInt(1) << BigInt(x);
      if ((val & bitMask) !== BigInt(0)) {
        result.push(bitMask.toString(16).toUpperCase());
      }
    }
  } catch { /* ignore */ }
  return result;
}

export function getBandName(hexCode: string): string {
  if (!hexCode) return '';
  const decoded = decodeLteBand(hexCode);
  if (decoded && decoded !== hexCode) return decoded;
  const band = LTE_BANDS.find(b => b.hexValue.toUpperCase() === hexCode.replace(/^0x/i, '').toUpperCase());
  return band?.name || hexCode;
}

// ============================================================================
// 2. قاعدة بيانات ومطابقة ARFCN / EARFCN / NR-ARFCN (3GPP Accurate Engine)
// ============================================================================

export interface ArfcnDetails {
  band: string;             // '1', '3', 'N78'
  bandNumber: number;       // 1, 3, 78
  generation: '4G' | '5G';
  duplex: 'FDD' | 'TDD' | 'SDL';
  dlFreqMhz: number;        // Downlink Carrier Center Frequency in MHz
  ulFreqMhz?: number;       // Uplink Carrier Center Frequency in MHz
  description: string;      // English / Telecom band name
  arabicDescription: string;// Arabic description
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
  { band: 25, duplex: 'FDD', dlStart: 8040, dlEnd: 8689, fDlOffset: 1930, ulStart: 26040, ulEnd: 26689, fUlOffset: 1850, name: 'B25 (1900 MHz Extended)', arName: 'تردد 1900 ميجاهرتز الممتد' },
  { band: 26, duplex: 'FDD', dlStart: 8690, dlEnd: 9039, fDlOffset: 859, ulStart: 26690, ulEnd: 27039, fUlOffset: 814, name: 'B26 (850 MHz Extended)', arName: 'تردد 850 ميجاهرتز الممتد' },
  { band: 28, duplex: 'FDD', dlStart: 9210, dlEnd: 9659, fDlOffset: 758, ulStart: 27210, ulEnd: 27659, fUlOffset: 703, name: 'B28 (700 MHz APT)', arName: 'تردد 700 ميجاهرتز عالي التغطية والمدى' },
  { band: 29, duplex: 'SDL', dlStart: 9660, dlEnd: 9769, fDlOffset: 717, name: 'B29 (700 MHz Lower SDL)', arName: 'تردد 700 ميجاهرتز تنزيل فقط' },
  { band: 30, duplex: 'FDD', dlStart: 9770, dlEnd: 9869, fDlOffset: 2350, ulStart: 27670, ulEnd: 27769, fUlOffset: 2305, name: 'B30 (2300 MHz WCS)', arName: 'تردد 2300 ميجاهرتز WCS' },
  { band: 32, duplex: 'SDL', dlStart: 9920, dlEnd: 10359, fDlOffset: 1452, name: 'B32 (1500 MHz L-Band SDL)', arName: 'تردد 1500 ميجاهرتز تنزيل مدمج' },
  { band: 34, duplex: 'TDD', dlStart: 36200, dlEnd: 36349, fDlOffset: 2010, name: 'B34 (2000 MHz TDD)', arName: 'تردد 2000 ميجاهرتز TDD' },
  { band: 38, duplex: 'TDD', dlStart: 37750, dlEnd: 38249, fDlOffset: 2570, name: 'B38 (2600 MHz TDD)', arName: 'تردد 2600 ميجاهرتز TDD' },
  { band: 39, duplex: 'TDD', dlStart: 38250, dlEnd: 38649, fDlOffset: 1880, name: 'B39 (1900 MHz TDD)', arName: 'تردد 1900 ميجاهرتز TDD' },
  { band: 40, duplex: 'TDD', dlStart: 38650, dlEnd: 39649, fDlOffset: 2300, name: 'B40 (2300 MHz TDD)', arName: 'تردد 2300 ميجاهرتز TDD واسع النطاق' },
  { band: 41, duplex: 'TDD', dlStart: 39650, dlEnd: 41589, fDlOffset: 2496, name: 'B41 (2500 MHz TDD BRS/EBS)', arName: 'تردد 2500 ميجاهرتز TDD فائق السرعة' },
  { band: 42, duplex: 'TDD', dlStart: 41590, dlEnd: 43589, fDlOffset: 3400, name: 'B42 (3500 MHz TDD CBRS)', arName: 'تردد 3500 ميجاهرتز TDD' },
  { band: 43, duplex: 'TDD', dlStart: 43590, dlEnd: 45589, fDlOffset: 3600, name: 'B43 (3700 MHz TDD)', arName: 'تردد 3700 ميجاهرتز TDD' },
  { band: 46, duplex: 'TDD', dlStart: 46790, dlEnd: 54539, fDlOffset: 5150, name: 'B46 (5200 MHz LAA)', arName: 'تردد 5200 ميجاهرتز LAA' },
  { band: 48, duplex: 'TDD', dlStart: 55240, dlEnd: 56739, fDlOffset: 3550, name: 'B48 (3500 MHz CBRS USA)', arName: 'تردد 3500 ميجاهرتز CBRS' },
  { band: 66, duplex: 'FDD', dlStart: 66436, dlEnd: 67335, fDlOffset: 2110, ulStart: 131972, ulEnd: 132671, fUlOffset: 1710, name: 'B66 (Extended AWS)', arName: 'تردد Extended AWS' },
];

interface NrArfcnRange {
  band: number;
  duplex: 'FDD' | 'TDD';
  start: number;
  end: number;
  minFreq: number;
  maxFreq: number;
  name: string;
  arName: string;
}

// 3GPP TS 38.104 Table 5.4.2.1-1 (NR-ARFCN Global frequency raster)
const NR_ARFCN_TABLE: NrArfcnRange[] = [
  { band: 1, duplex: 'FDD', start: 422000, end: 434000, minFreq: 2110, maxFreq: 2170, name: 'N1 (2100 MHz NR)', arName: '5G الجيل الخامس - تردد 2100' },
  { band: 2, duplex: 'FDD', start: 386000, end: 398000, minFreq: 1930, maxFreq: 1990, name: 'N2 (1900 MHz NR)', arName: '5G الجيل الخامس - تردد 1900' },
  { band: 3, duplex: 'FDD', start: 361000, end: 376000, minFreq: 1805, maxFreq: 1880, name: 'N3 (1800 MHz NR)', arName: '5G الجيل الخامس - تردد 1800' },
  { band: 5, duplex: 'FDD', start: 173800, end: 178800, minFreq: 869, maxFreq: 894, name: 'N5 (850 MHz NR)', arName: '5G الجيل الخامس - تردد 850' },
  { band: 7, duplex: 'FDD', start: 524000, end: 538000, minFreq: 2620, maxFreq: 2690, name: 'N7 (2600 MHz NR)', arName: '5G الجيل الخامس - تردد 2600' },
  { band: 8, duplex: 'FDD', start: 185000, end: 192000, minFreq: 925, maxFreq: 960, name: 'N8 (900 MHz NR)', arName: '5G الجيل الخامس - تردد 900' },
  { band: 12, duplex: 'FDD', start: 145800, end: 149200, minFreq: 729, maxFreq: 746, name: 'N12 (700 MHz NR)', arName: '5G الجيل الخامس - تردد 700' },
  { band: 20, duplex: 'FDD', start: 158200, end: 164200, minFreq: 791, maxFreq: 821, name: 'N20 (800 MHz NR)', arName: '5G الجيل الخامس - تردد 800' },
  { band: 28, duplex: 'FDD', start: 151600, end: 160600, minFreq: 758, maxFreq: 803, name: 'N28 (700 MHz APT NR)', arName: '5G الجيل الخامس - تردد 700 المنخفض' },
  { band: 38, duplex: 'TDD', start: 514000, end: 524000, minFreq: 2570, maxFreq: 2620, name: 'N38 (2600 MHz TDD NR)', arName: '5G الجيل الخامس - تردد 2600 TDD' },
  { band: 40, duplex: 'TDD', start: 460000, end: 480000, minFreq: 2300, maxFreq: 2400, name: 'N40 (2300 MHz TDD NR)', arName: '5G الجيل الخامس - تردد 2300 TDD' },
  { band: 41, duplex: 'TDD', start: 499200, end: 537999, minFreq: 2496, maxFreq: 2690, name: 'N41 (2500 MHz TDD NR)', arName: '5G الجيل الخامس - تردد 2500 TDD فائق السرعة' },
  { band: 66, duplex: 'FDD', start: 422000, end: 440000, minFreq: 2110, maxFreq: 2200, name: 'N66 (AWS NR)', arName: '5G الجيل الخامس - تردد AWS' },
  { band: 71, duplex: 'FDD', start: 123400, end: 130400, minFreq: 617, maxFreq: 652, name: 'N71 (600 MHz NR)', arName: '5G الجيل الخامس - تردد 600' },
  { band: 78, duplex: 'TDD', start: 620000, end: 653333, minFreq: 3300, maxFreq: 3800, name: 'N78 (3500 MHz Sub-6 NR)', arName: '5G الجيل الخامس - تردد 3500 Sub-6 الرئيسي' },
  { band: 77, duplex: 'TDD', start: 620000, end: 680000, minFreq: 3300, maxFreq: 4200, name: 'N77 (3700 MHz C-Band NR)', arName: '5G الجيل الخامس - تردد 3700 C-Band' },
  { band: 79, duplex: 'TDD', start: 693334, end: 733333, minFreq: 4400, maxFreq: 5000, name: 'N79 (4700 MHz NR)', arName: '5G الجيل الخامس - تردد 4700' },
];

/**
 * تحليل شامل لرقم القناة ARFCN / EARFCN / NR-ARFCN وفق معايير 3GPP الرسمية
 */
export function getArfcnDetails(arfcnNum: number): ArfcnDetails | null {
  if (isNaN(arfcnNum) || arfcnNum <= 0) return null;

  // 1. فحص قنوات 4G LTE EARFCN (رقم القناة عادة أقل من 100,000 باستثناء UL B66)
  if (arfcnNum < 100000 || (arfcnNum >= 131972 && arfcnNum <= 132671)) {
    for (const r of LTE_EARFCN_TABLE) {
      // فحص Downlink EARFCN
      if (arfcnNum >= r.dlStart && arfcnNum <= r.dlEnd) {
        const dlFreqMhz = Math.round((r.fDlOffset + 0.1 * (arfcnNum - r.dlStart)) * 10) / 10;
        let ulFreqMhz: number | undefined = undefined;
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
      // فحص Uplink EARFCN
      if (r.ulStart !== undefined && r.ulEnd !== undefined && arfcnNum >= r.ulStart && arfcnNum <= r.ulEnd) {
        const ulFreqMhz = Math.round((r.fUlOffset! + 0.1 * (arfcnNum - r.ulStart)) * 10) / 10;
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

  // 2. فحص قنوات 5G NR (NR-ARFCN >= 100,000)
  for (const nr of NR_ARFCN_TABLE) {
    if (arfcnNum >= nr.start && arfcnNum <= nr.end) {
      let freqMhz = 0;
      if (arfcnNum < 600000) {
        // Delta F = 5 kHz
        freqMhz = Math.round((arfcnNum * 0.005) * 10) / 10;
      } else {
        // Delta F = 15 kHz, F_Ref-Offs = 3000 MHz, N_Ref-Offs = 600000
        freqMhz = Math.round((3000 + (arfcnNum - 600000) * 0.015) * 10) / 10;
      }
      return {
        band: `N${nr.band}`,
        bandNumber: nr.band,
        generation: '5G',
        duplex: nr.duplex,
        dlFreqMhz: freqMhz,
        ulFreqMhz: nr.duplex === 'FDD' ? freqMhz : undefined,
        description: nr.name,
        arabicDescription: nr.arName,
      };
    }
  }

  return null;
}

/**
 * تحويل رقم القناة ARFCN / EARFCN / NR-ARFCN إلى اسم أو رقم التردد
 * متوافق بنسبة 100% مع كافة راوترات هواوي 4G و 5G ومعيار 3GPP
 */
export function arfcnToBand(arfcnNum: number): string {
  const details = getArfcnDetails(arfcnNum);
  if (details) {
    return details.band; // '1', '3', '28', '40', '41', 'N78', إلخ
  }
  return '';
}

// ============================================================================
// 3. جداول التضمين الرقمي (MCS, QAM, TBS, Spectral Efficiency) - 3GPP TS 36.213
// ============================================================================

export interface McsAnalysis {
  mcs: number;
  qam: 'QPSK' | '16QAM' | '64QAM' | '256QAM' | '-';
  bitsPerSymbol: number;       // Modulation Order Qm: 2, 4, 6, 8
  tbsIndex: number;            // Transport Block Size Index
  codeRate: number;            // Normalized Code Rate (0.0 to 1.0)
  spectralEfficiency: number;  // Spectral Efficiency in bits/s/Hz
  maxThroughput20Mhz2x2: number; // Max PHY Throughput in 20 MHz (2x2 MIMO) Mbps
  maxThroughput20Mhz4x4: number; // Max PHY Throughput in 20 MHz (4x4 MIMO) Mbps
  color: string;
  bg: string;
  badgeClass: string;
  retransmission: boolean;
  description: string;
}

// جدول 3GPP TS 36.213 Table 7.1.7.1-2 (256QAM Downlink MCS)
const MCS_256QAM_TABLE: Array<{
  qam: 'QPSK' | '16QAM' | '64QAM' | '256QAM';
  qm: number;
  itbs: number;
  eff: number;
  rate: number;
  retrans?: boolean;
}> = [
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
  // Retransmissions
  { qam: 'QPSK', qm: 2, itbs: 8, eff: 1.18, rate: 0.59, retrans: true },
  { qam: '16QAM', qm: 4, itbs: 15, eff: 2.57, rate: 0.64, retrans: true },
  { qam: '64QAM', qm: 6, itbs: 24, eff: 5.12, rate: 0.85, retrans: true },
  { qam: '256QAM', qm: 8, itbs: 27, eff: 5.95, rate: 0.74, retrans: true },
];

/**
 * تحليل كامل لرقم MCS وفق معيار 3GPP TS 36.213 و 38.214
 */
export function analyzeMcs(mcsInput: number | string): McsAnalysis {
  const mcs = typeof mcsInput === 'number' ? mcsInput : parseInt(String(mcsInput).trim(), 10);
  if (isNaN(mcs) || mcs < 0 || mcs > 31) {
    return {
      mcs: -1,
      qam: '-',
      bitsPerSymbol: 0,
      tbsIndex: 0,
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

  const item = MCS_256QAM_TABLE[mcs];
  let color = '#f97316';
  let bg = 'bg-orange-950/80 text-orange-400 border-orange-500/40';
  let badgeClass = 'bg-orange-950/80 text-orange-400 border-orange-500/40';

  if (item.qam === '256QAM') {
    color = '#10b981';
    bg = 'bg-emerald-950/80 text-emerald-400 border-emerald-500/40';
    badgeClass = 'bg-emerald-950/80 text-emerald-400 border-emerald-500/40 shadow-emerald-950 shadow-sm';
  } else if (item.qam === '64QAM') {
    color = '#f59e0b';
    bg = 'bg-amber-950/80 text-amber-300 border-amber-500/40';
    badgeClass = 'bg-amber-950/80 text-amber-300 border-amber-500/40';
  } else if (item.qam === '16QAM') {
    color = '#eab308';
    bg = 'bg-yellow-950/80 text-yellow-400 border-yellow-500/40';
    badgeClass = 'bg-yellow-950/80 text-yellow-400 border-yellow-500/40';
  }

  // حساب السرعة النظرية القصوى لـ 20 ميجاهرتز (100 PRB = 13,440 data RE/subframe)
  const throughput2x2 = Math.round(13.44 * item.qm * item.rate * 2);
  const throughput4x4 = Math.round(13.44 * item.qm * item.rate * 4);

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
    retransmission: Boolean(item.retrans),
    description: `${item.qam} (${item.qm} bits/sym, TBS ${item.itbs})`,
  };
}

/**
 * حساب نمط التضمين الرقمي QAM وقيمة TBS من رقم MCS
 * متوافق بشكل كامل مع فيرموير هواوي وإسكربت Huawei Manager الأصلي
 */
export function calcQam(mcsStr: string): { qam: string; tbs: string; color: string; bg: string } {
  const analysis = analyzeMcs(mcsStr);
  return {
    qam: analysis.qam,
    tbs: analysis.mcs >= 0 ? String(analysis.tbsIndex) : '-',
    color: analysis.color,
    bg: analysis.bg,
  };
}

// ============================================================================
// 4. خوارزمية فك تشفير وتسمية خلايا الأبراج (eNodeB ID / Sector / PCI / Cell ID)
// ============================================================================

export interface TowerDetails {
  eci: number;              // E-UTRAN Cell Identifier (28-bit)
  eciHex: string;           // Hex representation e.g. "0x0246B401"
  enodebId: number;         // Macro eNodeB ID (20-bit): eci >> 8
  enodebHex: string;        // Hex eNodeB ID e.g. "0x0246B4"
  sectorId: number;         // Sector ID / Local Cell ID: eci & 0xFF
  sectorHex: string;        // Hex Sector e.g. "0x01"
  sectorOrientation: string;// Estimated sector name (Alpha, Beta, Gamma)
  pci: number;              // Physical Cell ID (0 - 503 LTE / 0 - 1007 5G)
  pss: number;              // Primary Synchronization Signal (pci % 3)
  sss: number;              // Secondary Synchronization Signal Group (pci / 3)
  crsInterferenceWarning: boolean; // Flag for CRS reference signal collision
  tac?: string;
  tacHex?: string;
  cellMapperUrl: string;    // Deep link to CellMapper
}

/**
 * فك تشفير رقم الخلية Cell ID و PCI بدقة رياضية 100%
 * مع تقسيم البرج eNodeB (20-bit) والقطاع Sector (8-bit) وفق معيار 3GPP TS 36.401
 */
export function decodeTowerCell(
  cellIdInput: string | number,
  pciInput?: string | number,
  tacInput?: string | number,
  plmnInput?: string
): TowerDetails {
  let eci = 0;
  const rawStr = String(cellIdInput || '').trim();

  // معالجة المدخل سواء كان بصيغة Hex (0x...) أو عشري
  if (rawStr.startsWith('0x') || rawStr.startsWith('0X')) {
    eci = parseInt(rawStr, 16) || 0;
  } else if (/^[0-9a-fA-F]+$/.test(rawStr) && (rawStr.length === 8 || /[a-fA-F]/.test(rawStr))) {
    eci = parseInt(rawStr, 16) || 0;
  } else {
    eci = parseInt(rawStr, 10) || 0;
  }

  // في شبكات LTE Macro: eNodeB ID يأخذ أول 20 بت، والقطاع يأخذ آخر 8 بت
  const enodebId = Math.floor(eci / 256);
  const sectorId = eci % 256;

  // فك تشفير PCI (Physical Cell ID = 3 * SSS + PSS)
  const pciNum = parseInt(String(pciInput || '0').trim(), 10) || 0;
  const pss = pciNum % 3; // 0, 1, 2
  const sss = Math.floor(pciNum / 3);

  // تقدير اتجاه القطاع (Azimuth Sector Modeling)
  let sectorOrientation = `قطاع ${sectorId}`;
  if (sectorId === 0 || sectorId === 1 || sectorId === 11 || sectorId === 21) {
    sectorOrientation = `القطاع الأول Alpha (~0°-60° ش/ش.ق)`;
  } else if (sectorId === 2 || sectorId === 12 || sectorId === 22) {
    sectorOrientation = `القطاع الثاني Beta (~120°-180° ج/ج.ش)`;
  } else if (sectorId === 3 || sectorId === 13 || sectorId === 23) {
    sectorOrientation = `القطاع الثالث Gamma (~240°-300° غ/ج.غ)`;
  }

  // معالجة TAC
  const tacStr = String(tacInput || '').trim();
  let tacHex = '';
  if (tacStr) {
    const tacNum = parseInt(tacStr, 10);
    if (!isNaN(tacNum)) {
      tacHex = '0x' + tacNum.toString(16).toUpperCase();
    }
  }

  // رابط CellMapper العالمي
  const mcc = plmnInput ? plmnInput.slice(0, 3) : '420';
  const mnc = plmnInput ? plmnInput.slice(3) : '01';
  const cellMapperUrl = enodebId > 0
    ? `https://www.cellmapper.net/map?MCC=${mcc}&MNC=${mnc}&type=LTE&latitude=0&longitude=0&zoom=14`
    : 'https://www.cellmapper.net/';

  return {
    eci,
    eciHex: '0x' + eci.toString(16).toUpperCase().padStart(8, '0'),
    enodebId,
    enodebHex: '0x' + enodebId.toString(16).toUpperCase(),
    sectorId,
    sectorHex: '0x' + sectorId.toString(16).toUpperCase().padStart(2, '0'),
    sectorOrientation,
    pci: pciNum,
    pss,
    sss,
    crsInterferenceWarning: pciNum > 0 && pss === 0, // Reminder for CRS overlap
    tac: tacStr,
    tacHex,
    cellMapperUrl,
  };
}

// ============================================================================
// 5. قاعدة بيانات شركات الاتصالات (Carriers Database)
// ============================================================================

export const CARRIERS: Record<string, { name: string; country: string; flag: string }> = {
  // المملكة العربية السعودية
  '42001': { name: 'STC (الاتصالات السعودية)', country: 'السعودية', flag: '🇸🇦' },
  '42003': { name: 'Mobily (موبايلي)', country: 'السعودية', flag: '🇸🇦' },
  '42004': { name: 'Zain KSA (زين السعودية)', country: 'السعودية', flag: '🇸🇦' },
  '42005': { name: 'Virgin Mobile (فيرجن)', country: 'السعودية', flag: '🇸🇦' },
  '42006': { name: 'Lebara (ليبارا)', country: 'السعودية', flag: '🇸🇦' },
  '42021': { name: 'Salam Telecom (سلام)', country: 'السعودية', flag: '🇸🇦' },
  '42007': { name: 'Red Bull Mobile', country: 'السعودية', flag: '🇸🇦' },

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
  '41677': { name: 'Orange Jordan (أورنج الأردن)', country: 'الأردن', flag: '🇯🇴' },
  '41602': { name: 'Umniah (أمنية)', country: 'الأردن', flag: '🇯🇴' },

  // مصر
  '60201': { name: 'Vodafone Egypt (فودافون مصر)', country: 'مصر', flag: '🇪🇬' },
  '60202': { name: 'Orange Egypt (أورنج مصر)', country: 'مصر', flag: '🇪🇬' },
  '60203': { name: 'Etisalat Egypt (اتصالات مصر)', country: 'مصر', flag: '🇪🇬' },
  '60204': { name: 'WE (المصرية للاتصالات)', country: 'مصر', flag: '🇪🇬' },

  // العراق
  '41820': { name: 'Zain Iraq (زين العراق)', country: 'العراق', flag: '🇮🇶' },
  '41805': { name: 'Asiacell (آسيا سيل)', country: 'العراق', flag: '🇮🇶' },
  '41840': { name: 'Korek Telecom (كورك)', country: 'العراق', flag: '🇮🇶' },
};

export function getCarrierInfo(mcc_mnc: string): { name: string; country: string; flag: string } | null {
  if (!mcc_mnc) return null;
  const clean = mcc_mnc.replace(/[^\d]/g, '');
  return CARRIERS[clean] || null;
}

/**
 * فك تشفير نصوص رسائل SMS واستجابات USSD المشفرة بنظام UCS-2 Hex في راوترات هواوي
 */
export function decodeUcs2OrText(raw: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  // Check if it's hex encoded: length >= 4, multiple of 4, only hex characters
  if (trimmed.length >= 4 && trimmed.length % 4 === 0 && /^[0-9a-fA-F]+$/.test(trimmed)) {
    // Avoid accidentally decoding pure 4-8 digit numbers (like PINs, OTPs, or years "2026", "9200", "1234")
    const isPureDigits = /^\d+$/.test(trimmed);
    if (isPureDigits && trimmed.length <= 8) {
      return raw;
    }
    try {
      let decoded = '';
      let isSensible = true;
      for (let i = 0; i < trimmed.length; i += 4) {
        const code = parseInt(trimmed.substring(i, i + 4), 16);
        // Valid unicode characters should not be control codes (except newline, tab, cr)
        if (code < 32 && code !== 10 && code !== 13 && code !== 9) {
          isSensible = false;
          break;
        }
        decoded += String.fromCharCode(code);
      }
      if (isSensible && decoded.trim().length > 0) {
        return decoded;
      }
    } catch {
      return raw;
    }
  }
  return raw;
}
