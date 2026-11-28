import { describe, expect, it } from 'vitest';
import {
  LTE_BANDS,
  analyzeMcs,
  decodeEarfcn,
  decodeLteBand,
  decodeTowerCell,
  decodeUcs2OrText,
  extractBandsFromHex,
} from '../../utils/bandInfo';
import { calcSignalQuality, getNetworkTypeInfo } from '../../utils/signalCalc';

describe('3GPP RF math, Tower Cell, EARFCN, MCS, Signal Quality & UCS-2', () => {
  describe('decodeTowerCell', () => {
    it('parses Base-10 cell_id strictly and preserves valid PCI = 0', () => {
      const tower = decodeTowerCell('38192451', '0');
      expect(tower.eci).toBe(38192451);
      expect(tower.enodebId).toBe(149189);
      expect(tower.sectorId).toBe(67);
      expect(tower.pci).toBe(0);
      expect(tower.pss).toBe(0);
      expect(tower.sss).toBe(0);
    });

    it('parses explicit 0x hex cell_id and distinguishes missing PCI as null', () => {
      const tower = decodeTowerCell('0x246C343', '');
      expect(tower.eci).toBe(0x246c343);
      expect(tower.enodebId).toBe(0x246c343 >> 8);
      expect(tower.sectorId).toBe(0x246c343 & 0xff);
      expect(tower.pci).toBeNull();
      expect(tower.pss).toBeNull();
      expect(tower.sss).toBeNull();
    });
  });

  describe('LTE_BANDS and band hex decoding', () => {
    it('extracts B3 + B28 from 8000004', () => {
      expect(extractBandsFromHex('8000004')).toEqual(['4', '8000000']);
      expect(decodeLteBand('8000004')).toBe('B3 + B28');
    });

    it('contains strictly valid 64-bit 4G LTE bands (NO B66, NO N77/N78/N79)', () => {
      const ids = LTE_BANDS.map((b) => b.id);
      expect(ids).not.toContain('B66');
      expect(ids).not.toContain('N77');
      expect(ids).not.toContain('N78');
      expect(ids).not.toContain('N79');
      expect(ids.some((id) => id.startsWith('N'))).toBe(false);
    });
  });

  describe('decodeEarfcn', () => {
    it('decodes EARFCN 0 as LTE B1 2110.0 MHz', () => {
      const res = decodeEarfcn(0);
      expect(res).not.toBeNull();
      expect(res?.band).toBe('1');
      expect(res?.bandNumber).toBe(1);
      expect(res?.generation).toBe('4G');
      expect(res?.dlFreqMhz).toBe(2110.0);
    });

    it('decodes B3 EARFCN 1300 as 1815.0 MHz and rejects negative EARFCN', () => {
      const b3 = decodeEarfcn(1300);
      expect(b3?.band).toBe('3');
      expect(b3?.dlFreqMhz).toBe(1815.0);
      expect(decodeEarfcn(-1)).toBeNull();
    });
  });

  describe('getNetworkTypeInfo', () => {
    it('maps Huawei CurrentNetworkTypeEx codes accurately', () => {
      expect(getNetworkTypeInfo('1011').generation).toBe('4G+');
      expect(getNetworkTypeInfo('44').generation).toBe('3G');
      expect(getNetworkTypeInfo('101').generation).toBe('4G');
      expect(getNetworkTypeInfo('111').generation).toBe('5G');
      expect(getNetworkTypeInfo('9999').generation).toBe('UNKNOWN');
    });
  });

  describe('analyzeMcs', () => {
    it('reports 64QAM for MCS 25 on 64QAM Cat 6 hardware (NOT 256QAM)', () => {
      const cat6 = analyzeMcs(25, 'dl', '64QAM');
      expect(cat6.qam).toBe('64QAM');
      expect(cat6.retransmission).toBe(false);

      const cat11 = analyzeMcs(25, 'dl', '256QAM');
      expect(cat11.qam).toBe('256QAM');
    });

    it('marks MCS 29 as Retransmission with reserved TBS (-1)', () => {
      const retx = analyzeMcs(29, 'dl', '64QAM');
      expect(retx.retransmission).toBe(true);
      expect(retx.tbsIndex).toBe(-1);
    });
  });

  describe('calcSignalQuality', () => {
    it('treats SINR 0 dB as valid and rejects invalid RSRP/SINR sentinels', () => {
      const sinr0 = calcSignalQuality('sinr', 0);
      expect(sinr0.valid).toBe(true);
      expect(sinr0.percent).toBeGreaterThan(0);

      for (const invalid of [
        calcSignalQuality('rsrp', 0),
        calcSignalQuality('rsrp', 255),
        calcSignalQuality('sinr', Number.NaN),
        calcSignalQuality('rsrp', null),
      ]) {
        expect(invalid.valid).toBe(false);
        expect(invalid.percent).toBe(0);
      }
    });

    it('is strictly monotonic across SINR and RSRP ranges (no inversion below floor)', () => {
      const sinrNeg20 = calcSignalQuality('sinr', -20);
      const sinrNeg15 = calcSignalQuality('sinr', -15);
      expect(sinrNeg20.valid).toBe(true);
      expect(sinrNeg15.valid).toBe(true);
      expect(sinrNeg20.percent).toBeLessThanOrEqual(sinrNeg15.percent);

      let prevSinr = -1;
      for (let v = -25; v <= 30; v++) {
        const res = calcSignalQuality('sinr', v);
        expect(res.valid).toBe(true);
        expect(res.percent).toBeGreaterThanOrEqual(prevSinr);
        prevSinr = res.percent;
      }

      let prevRsrp = -1;
      for (let v = -140; v <= -45; v += 5) {
        const res = calcSignalQuality('rsrp', v);
        expect(res.valid).toBe(true);
        expect(res.percent).toBeGreaterThanOrEqual(prevRsrp);
        prevRsrp = res.percent;
      }
    });
  });

  describe('decodeUcs2OrText', () => {
    it('returns plain phone numbers unchanged (never mangled into CJK)', () => {
      expect(decodeUcs2OrText('077012345678')).toBe('077012345678');
    });

    it('still decodes genuine Arabic UCS-2 hex payloads', () => {
      // 'مرحبا' in UTF-16BE hex
      expect(decodeUcs2OrText('06450631062D06280627')).toBe('مرحبا');
    });
  });
});
