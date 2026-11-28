import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeHourlySummary,
  formatHistoryCsv,
  telemetryDb,
  type TelemetryRecord,
} from '../storage/telemetryDb';

const HOUR_MS = 60 * 60 * 1000;

function makeRecord(overrides: Partial<TelemetryRecord> = {}): TelemetryRecord {
  return {
    timestamp: Date.now(),
    host: '192.168.8.1',
    rsrp: -90,
    rsrq: -8,
    sinr: 15,
    band: 'B3',
    enodebId: 149189,
    pci: 124,
    wanIp: '10.87.26.179',
    euPingMs: 84.5,
    ...overrides,
  };
}

describe('24-Hour Historical Telemetry Store (telemetryDb)', () => {
  beforeEach(async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-28T18:00:00.000Z'));
    await telemetryDb.clearHistory();
  });

  afterEach(async () => {
    await telemetryDb.clearHistory();
    vi.useRealTimers();
  });

  describe('recordSample, host isolation & time-window filtering', () => {
    it('isolates telemetry records per normalized router host and filters 1h / 6h / 24h windows', async () => {
      const now = Date.now();

      await telemetryDb.recordSample(
        makeRecord({ timestamp: now - 20 * 60 * 1000, host: 'http://192.168.8.1/', sinr: 20 })
      );
      await telemetryDb.recordSample(
        makeRecord({ timestamp: now - 3 * HOUR_MS, host: '192.168.8.1', sinr: 14 })
      );
      await telemetryDb.recordSample(
        makeRecord({ timestamp: now - 12 * HOUR_MS, host: '192.168.8.1', sinr: 10 })
      );
      await telemetryDb.recordSample(
        makeRecord({ timestamp: now - 25 * HOUR_MS, host: '192.168.8.1', sinr: 5 })
      );

      // Different router host should stay strictly isolated
      await telemetryDb.recordSample(
        makeRecord({ timestamp: now - 10 * 60 * 1000, host: '192.168.1.1', sinr: 25, band: 'B28' })
      );

      const h1 = await telemetryDb.getHistory('192.168.8.1', 1);
      const h6 = await telemetryDb.getHistory('192.168.8.1', 6);
      const h24 = await telemetryDb.getHistory('192.168.8.1', 24);
      const otherHost = await telemetryDb.getHistory('192.168.1.1', 24);

      expect(h1.map((r) => r.sinr)).toEqual([20]);
      expect(h6.map((r) => r.sinr)).toEqual([14, 20]);
      expect(h24.map((r) => r.sinr)).toEqual([10, 14, 20]);
      expect(otherHost.map((r) => r.sinr)).toEqual([25]);
      expect(await telemetryDb.getCount('192.168.8.1')).toBe(3);
      expect(await telemetryDb.getCount('192.168.1.1')).toBe(1);
    });

    it('sorts history chronologically ascending and upserts matching timestamps', async () => {
      const now = Date.now();
      await telemetryDb.recordSample(makeRecord({ timestamp: now - 1000, sinr: 12 }));
      await telemetryDb.recordSample(makeRecord({ timestamp: now - 5000, sinr: 8 }));
      await telemetryDb.recordSample(makeRecord({ timestamp: now - 1000, sinr: 19 }));

      const history = await telemetryDb.getHistory('192.168.8.1', 1);
      expect(history).toHaveLength(2);
      expect(history[0].sinr).toBe(8);
      expect(history[1].sinr).toBe(19);
    });
  });

  describe('24-hour auto-pruning of stale records', () => {
    it('physically prunes records older than 24 hours on throttled write cadence', async () => {
      const now = Date.now();
      const staleTs = now - 26 * HOUR_MS;

      // Insert stale record (>24h old)
      await telemetryDb.recordSample(makeRecord({ timestamp: staleTs, sinr: 1 }));

      // Trigger >=10 writes so PRUNE_EVERY_N_WRITES executes
      for (let i = 1; i <= 10; i++) {
        await telemetryDb.recordSample(
          makeRecord({ timestamp: now - (11 - i) * 60_000, sinr: 10 + i })
        );
      }

      // Move system clock back to staleTs + 1h: if staleTs were still stored, a 24h query would return it.
      vi.setSystemTime(staleTs + HOUR_MS);
      const afterPrune = await telemetryDb.getHistory('192.168.8.1', 24);
      expect(afterPrune.some((r) => r.timestamp === staleTs)).toBe(false);
    });
  });

  describe('computeHourlySummary', () => {
    it('returns empty array for empty input', () => {
      expect(computeHourlySummary([])).toEqual([]);
    });

    it('computes rounded averages, dominant band, and sorted local hours', () => {
      const h09a = new Date(2026, 10, 28, 9, 10, 0).getTime();
      const h09b = new Date(2026, 10, 28, 9, 30, 0).getTime();
      const h09c = new Date(2026, 10, 28, 9, 50, 0).getTime();
      const h21a = new Date(2026, 10, 28, 21, 5, 0).getTime();

      const buckets = computeHourlySummary([
        makeRecord({ timestamp: h21a, sinr: 6, rsrp: -102, euPingMs: null, band: 'B28' }),
        makeRecord({ timestamp: h09a, sinr: 12, rsrp: -88, euPingMs: 80, band: 'B3' }),
        makeRecord({ timestamp: h09b, sinr: 15, rsrp: -90, euPingMs: 90, band: 'B3 + B28' }),
        makeRecord({ timestamp: h09c, sinr: 16, rsrp: -87, euPingMs: 85, band: 'B3' }),
      ]);

      expect(buckets).toHaveLength(2);
      expect(buckets[0]).toEqual({
        hour: 9,
        label: '09:00',
        sampleCount: 3,
        avgSinr: 14.3,
        avgRsrp: -88.3,
        avgEuPingMs: 85,
        dominantBand: 'B3',
      });
      expect(buckets[1]).toEqual({
        hour: 21,
        label: '21:00',
        sampleCount: 1,
        avgSinr: 6,
        avgRsrp: -102,
        avgEuPingMs: null,
        dominantBand: 'B28',
      });
    });
  });

  describe('formatHistoryCsv', () => {
    it('outputs UTF-8 BOM, exact headers, sorted rows, and properly escaped cells', () => {
      const t1 = Date.UTC(2026, 10, 28, 12, 0, 0);
      const t2 = Date.UTC(2026, 10, 28, 12, 30, 0);

      const csv = formatHistoryCsv([
        makeRecord({
          timestamp: t2,
          host: '192.168.8.1',
          band: 'B3, "CA"',
          rsrp: -91,
          rsrq: -9,
          sinr: 14,
          enodebId: 149189,
          pci: 124,
          wanIp: null,
          euPingMs: null,
        }),
        makeRecord({
          timestamp: t1,
          host: '192.168.8.1',
          band: 'B3',
          rsrp: -88,
          rsrq: -7,
          sinr: 18,
          enodebId: 149189,
          pci: 124,
          wanIp: '10.87.26.179',
          euPingMs: 82.4,
        }),
      ]);

      expect(csv.startsWith('\uFEFF')).toBe(true);
      const lines = csv.slice(1).split('\n');
      expect(lines).toHaveLength(3);
      expect(lines[0]).toBe(
        'Timestamp,Host,Band,RSRP_dBm,RSRQ_dB,SINR_dB,eNodeB,PCI,WAN_IP,EU_Frankfurt_ms'
      );
      expect(lines[1]).toBe(
        '2026-11-28T12:00:00.000Z,192.168.8.1,B3,-88,-7,18,149189,124,10.87.26.179,82.4'
      );
      expect(lines[2]).toBe(
        '2026-11-28T12:30:00.000Z,192.168.8.1,"B3, ""CA""",-91,-9,14,149189,124,,'
      );
    });
  });

  describe('clearHistory', () => {
    it('clears a single host without affecting others, and clears all when host omitted', async () => {
      const now = Date.now();
      await telemetryDb.recordSample(makeRecord({ timestamp: now - 2000, host: '192.168.8.1' }));
      await telemetryDb.recordSample(makeRecord({ timestamp: now - 1000, host: '192.168.1.1' }));

      await telemetryDb.clearHistory('192.168.8.1');
      expect(await telemetryDb.getCount('192.168.8.1')).toBe(0);
      expect(await telemetryDb.getCount('192.168.1.1')).toBe(1);

      await telemetryDb.clearHistory();
      expect(await telemetryDb.getCount('192.168.1.1')).toBe(0);
    });
  });
});
