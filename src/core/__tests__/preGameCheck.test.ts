import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SignalInfo } from '../../api/types';
import {
  DEFAULT_PREGAME_CONFIG,
  evaluatePreGameResult,
  getPreGameConfig,
  savePreGameConfig,
} from '../../utils/preGameCheck';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function makeSignal(overrides: Partial<SignalInfo> = {}): SignalInfo {
  return {
    rssi: -65,
    rsrp: -88,
    rsrq: -7,
    sinr: 18,
    rscp: 0,
    ecio: 0,
    txpower: 12,
    cellId: '38192451', // Base-10 -> eNodeB 149189, sector 67
    pci: '124',
    lac: '',
    tac: '4021',
    enodebId: '149189',
    shortCellId: '67',
    plmn: '42001',
    band: '3',
    dlBandwidth: '20MHz',
    ulBandwidth: '20MHz',
    networkType: '4G+',
    arfcn: '1300',
    ...overrides,
  };
}

describe('Pre-Game Quick Check engine (evaluatePreGameResult & config persistence)', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('evaluatePreGameResult verdicts', () => {
    it('returns ready when IP, tower, RF, and Frankfurt ping all pass', () => {
      const result = evaluatePreGameResult({
        wanIp: '10.87.26.179',
        targetSubnet: '10.87.*',
        signal: makeSignal({ sinr: 16, rsrp: -90 }),
        preferredTower: {
          enodebId: '149189',
          pci: '124',
          cellId: '38192451',
          savedAt: 1_700_000_000_000,
        },
        frankfurtSamples: [82, 85, 88],
        timestamp: 1_700_000_123_000,
      });

      expect(result.verdict).toBe('ready');
      expect(result.checks.ip.status).toBe('pass');
      expect(result.checks.tower.status).toBe('pass');
      expect(result.checks.rf.status).toBe('pass');
      expect(result.checks.euPing.status).toBe('pass');
      expect(result.frankfurtAvgMs).toBe(85);
      expect(result.frankfurtJitterMs).toBe(3);
      expect(result.isDemo).toBe(false);
      expect(result.timestamp).toBe(1_700_000_123_000);
    });

    it('returns ready when IP subnet and preferred tower are skipped and RF + ping pass', () => {
      const result = evaluatePreGameResult({
        wanIp: '10.87.26.179',
        targetSubnet: null,
        signal: makeSignal({ sinr: 12, rsrp: -95 }),
        preferredTower: null,
        frankfurtSamples: [90, 95, 100],
        isDemo: true,
      });

      expect(result.verdict).toBe('ready');
      expect(result.checks.ip.status).toBe('skipped');
      expect(result.checks.ip.value).toBe('10.87.26.179');
      expect(result.checks.tower.status).toBe('skipped');
      expect(result.checks.rf.status).toBe('pass');
      expect(result.checks.euPing.status).toBe('pass');
      expect(result.isDemo).toBe(true);
    });

    it('returns warning when same eNodeB has changed PCI and no checks fail', () => {
      const result = evaluatePreGameResult({
        wanIp: '10.87.26.179',
        targetSubnet: '10.87.*',
        signal: makeSignal({ pci: '305' }),
        preferredTower: {
          enodebId: '149189',
          pci: '124',
          cellId: '38192451',
          savedAt: 1_700_000_000_000,
        },
        frankfurtSamples: [80, 82, 84],
      });

      expect(result.checks.tower.status).toBe('warn');
      expect(result.verdict).toBe('warning');
    });

    it('returns not_ready when WAN IP misses target subnet or is missing', () => {
      const mismatch = evaluatePreGameResult({
        wanIp: '10.88.1.5',
        targetSubnet: '10.87.*',
        signal: makeSignal(),
        preferredTower: null,
        frankfurtSamples: [75, 78, 81],
      });
      expect(mismatch.checks.ip.status).toBe('fail');
      expect(mismatch.verdict).toBe('not_ready');

      const missingIp = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: '10.87.*',
        signal: makeSignal(),
        preferredTower: null,
        frankfurtSamples: [75, 78, 81],
      });
      expect(missingIp.checks.ip.status).toBe('fail');
      expect(missingIp.verdict).toBe('not_ready');
    });

    it('returns not_ready when tower eNodeB drifts from preferred tower', () => {
      const result = evaluatePreGameResult({
        wanIp: '10.87.10.2',
        targetSubnet: '10.87.*',
        signal: makeSignal({ cellId: '51200001', enodebId: '200000', pci: '124' }),
        preferredTower: {
          enodebId: '149189',
          pci: '124',
          cellId: '38192451',
          savedAt: 1_700_000_000_000,
        },
        frankfurtSamples: [80, 81, 82],
      });

      expect(result.checks.tower.status).toBe('fail');
      expect(result.verdict).toBe('not_ready');
    });
  });

  describe('RF check evaluation (pass / warn / fail)', () => {
    it('passes when SINR and RSRP meet or exceed thresholds', () => {
      const res = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: null,
        signal: makeSignal({ sinr: 10, rsrp: -100 }),
        preferredTower: null,
        frankfurtSamples: [80],
      });
      expect(res.checks.rf.status).toBe('pass');
    });

    it('warns on marginal RF (SINR >= 5 & RSRP >= -110, below target thresholds)', () => {
      const res = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: null,
        signal: makeSignal({ sinr: 7, rsrp: -105 }),
        preferredTower: null,
        frankfurtSamples: [80],
      });
      expect(res.checks.rf.status).toBe('warn');
      expect(res.verdict).toBe('warning');
    });

    it('fails on weak RF (SINR < 5 or RSRP < -110) or invalid/missing signal', () => {
      const weakSinr = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: null,
        signal: makeSignal({ sinr: 3, rsrp: -90 }),
        preferredTower: null,
        frankfurtSamples: [80],
      });
      expect(weakSinr.checks.rf.status).toBe('fail');
      expect(weakSinr.verdict).toBe('not_ready');

      const weakRsrp = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: null,
        signal: makeSignal({ sinr: 15, rsrp: -115 }),
        preferredTower: null,
        frankfurtSamples: [80],
      });
      expect(weakRsrp.checks.rf.status).toBe('fail');

      const invalidRsrp = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: null,
        signal: makeSignal({ sinr: 15, rsrp: 0 }),
        preferredTower: null,
        frankfurtSamples: [80],
      });
      expect(invalidRsrp.checks.rf.status).toBe('fail');

      const missingSignal = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: null,
        signal: null,
        preferredTower: {
          enodebId: '149189',
          pci: '124',
          cellId: '38192451',
          savedAt: 1_700_000_000_000,
        },
        frankfurtSamples: [80],
      });
      expect(missingSignal.checks.rf.status).toBe('fail');
      expect(missingSignal.checks.tower.status).toBe('fail');
    });
  });

  describe('Frankfurt EU ping evaluation (pass / warn / fail / timeout)', () => {
    it('passes when average ping <= maxFrankfurtPingMs (including partial null probes)', () => {
      const res = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: null,
        signal: makeSignal(),
        preferredTower: null,
        frankfurtSamples: [95, null, 105],
        config: { maxFrankfurtPingMs: 105 },
      });
      expect(res.checks.euPing.status).toBe('pass');
      expect(res.frankfurtAvgMs).toBe(100);
      expect(res.frankfurtJitterMs).toBe(10);
      expect(res.verdict).toBe('ready');
    });

    it('warns when average ping is between max and max + 25 ms', () => {
      const res = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: null,
        signal: makeSignal(),
        preferredTower: null,
        frankfurtSamples: [115, 120, 125],
        config: { maxFrankfurtPingMs: 105 },
      });
      expect(res.checks.euPing.status).toBe('warn');
      expect(res.frankfurtAvgMs).toBe(120);
      expect(res.verdict).toBe('warning');
    });

    it('fails when average ping exceeds max + 25 ms', () => {
      const res = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: null,
        signal: makeSignal(),
        preferredTower: null,
        frankfurtSamples: [135, 140, 145],
        config: { maxFrankfurtPingMs: 105 },
      });
      expect(res.checks.euPing.status).toBe('fail');
      expect(res.frankfurtAvgMs).toBe(140);
      expect(res.verdict).toBe('not_ready');
    });

    it('fails cleanly with null avg/jitter when all probes time out or array is empty', () => {
      const allTimeout = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: null,
        signal: makeSignal(),
        preferredTower: null,
        frankfurtSamples: [null, null, null],
      });
      expect(allTimeout.checks.euPing.status).toBe('fail');
      expect(allTimeout.frankfurtAvgMs).toBeNull();
      expect(allTimeout.frankfurtJitterMs).toBeNull();
      expect(allTimeout.verdict).toBe('not_ready');

      const emptySamples = evaluatePreGameResult({
        wanIp: null,
        targetSubnet: null,
        signal: makeSignal(),
        preferredTower: null,
        frankfurtSamples: [],
      });
      expect(emptySamples.checks.euPing.status).toBe('fail');
      expect(emptySamples.frankfurtAvgMs).toBeNull();
    });
  });

  describe('Pre-Game config persistence helpers', () => {
    it('returns DEFAULT_PREGAME_CONFIG when storage is empty or malformed', () => {
      expect(getPreGameConfig()).toEqual(DEFAULT_PREGAME_CONFIG);

      localStorage.setItem('hmanager_pregame_config_v1', '{invalid-json');
      expect(getPreGameConfig()).toEqual(DEFAULT_PREGAME_CONFIG);

      localStorage.setItem('hmanager_pregame_config_v1', '["not-an-object"]');
      expect(getPreGameConfig()).toEqual(DEFAULT_PREGAME_CONFIG);
    });

    it('persists partial updates and clamps out-of-range thresholds', () => {
      const updated = savePreGameConfig({ maxFrankfurtPingMs: 90 });
      expect(updated).toEqual({
        maxFrankfurtPingMs: 90,
        minSinrDb: DEFAULT_PREGAME_CONFIG.minSinrDb,
        minRsrpDbm: DEFAULT_PREGAME_CONFIG.minRsrpDbm,
      });
      expect(getPreGameConfig()).toEqual(updated);

      const clamped = savePreGameConfig({
        maxFrankfurtPingMs: 9999,
        minSinrDb: -99,
        minRsrpDbm: 10,
      });
      expect(clamped).toEqual({
        maxFrankfurtPingMs: 500,
        minSinrDb: -20,
        minRsrpDbm: -44,
      });

      const clampedLow = savePreGameConfig({
        maxFrankfurtPingMs: 5,
        minSinrDb: 99,
        minRsrpDbm: -200,
      });
      expect(clampedLow).toEqual({
        maxFrankfurtPingMs: 20,
        minSinrDb: 30,
        minRsrpDbm: -140,
      });
    });
  });
});
