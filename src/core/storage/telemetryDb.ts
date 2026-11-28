/**
 * 24-Hour Historical Telemetry IndexedDB Store (Zero Dependencies).
 * - Persists LTE/5G RF telemetry & optional EU Frankfurt ping samples in IndexedDB
 *   (`huawei_manager_telemetry_v1`, store `samples`, keyPath `timestamp`, index `by_host`).
 * - Falls back cleanly to an in-memory store when `indexedDB` is unavailable (Node/Vitest/restricted WebViews).
 * - Automatically prunes records older than 24 hours on a throttled cadence (~every 10 writes).
 */

import { HuaweiNet, isNativeAndroid } from '../transport/nativeNet';

export interface TelemetryRecord {
  timestamp: number;
  host: string;
  rsrp: number | null;
  rsrq: number | null;
  sinr: number | null;
  band: string;
  enodebId: number | null;
  pci: number | null;
  wanIp: string | null;
  euPingMs?: number | null;
}

export interface HourlyBucket {
  hour: number;
  label: string;
  sampleCount: number;
  avgSinr: number | null;
  avgRsrp: number | null;
  avgEuPingMs: number | null;
  dominantBand: string | null;
}

const DB_NAME = 'huawei_manager_telemetry_v1';
const DB_VERSION = 1;
const STORE_NAME = 'samples';
const HOST_INDEX = 'by_host';
const RETENTION_MS = 24 * 60 * 60 * 1000;
const PRUNE_EVERY_N_WRITES = 10;

function normalizeHost(host: string): string {
  return host.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '') || '192.168.8.1';
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Pure helper: aggregates telemetry records by local hour of day (0..23),
 * computing average SINR, average RSRP, average EU ping, and dominant LTE/5G band.
 */
export function computeHourlySummary(records: TelemetryRecord[]): HourlyBucket[] {
  if (!records.length) return [];

  const groups = new Map<number, TelemetryRecord[]>();
  for (const rec of records) {
    if (!Number.isFinite(rec.timestamp)) continue;
    const hour = new Date(rec.timestamp).getHours();
    const list = groups.get(hour);
    if (list) {
      list.push(rec);
    } else {
      groups.set(hour, [rec]);
    }
  }

  const sortedHours = Array.from(groups.keys()).sort((a, b) => a - b);
  const buckets: HourlyBucket[] = [];

  for (const hour of sortedHours) {
    const list = groups.get(hour) ?? [];
    let sinrSum = 0;
    let sinrCount = 0;
    let rsrpSum = 0;
    let rsrpCount = 0;
    let pingSum = 0;
    let pingCount = 0;
    const bandCounts = new Map<string, number>();

    for (const rec of list) {
      if (typeof rec.sinr === 'number' && Number.isFinite(rec.sinr)) {
        sinrSum += rec.sinr;
        sinrCount++;
      }
      if (typeof rec.rsrp === 'number' && Number.isFinite(rec.rsrp)) {
        rsrpSum += rec.rsrp;
        rsrpCount++;
      }
      if (typeof rec.euPingMs === 'number' && Number.isFinite(rec.euPingMs) && rec.euPingMs >= 0) {
        pingSum += rec.euPingMs;
        pingCount++;
      }
      const cleanBand = (rec.band ?? '').trim();
      if (cleanBand) {
        bandCounts.set(cleanBand, (bandCounts.get(cleanBand) ?? 0) + 1);
      }
    }

    let dominantBand: string | null = null;
    let maxBandCount = 0;
    for (const [band, count] of bandCounts.entries()) {
      if (count > maxBandCount) {
        maxBandCount = count;
        dominantBand = band;
      }
    }

    buckets.push({
      hour,
      label: `${String(hour).padStart(2, '0')}:00`,
      sampleCount: list.length,
      avgSinr: sinrCount > 0 ? round1(sinrSum / sinrCount) : null,
      avgRsrp: rsrpCount > 0 ? round1(rsrpSum / rsrpCount) : null,
      avgEuPingMs: pingCount > 0 ? round1(pingSum / pingCount) : null,
      dominantBand,
    });
  }

  return buckets;
}

/**
 * Pure helper: formats telemetry history into UTF-8 BOM CSV with clean headers.
 */
export function formatHistoryCsv(records: TelemetryRecord[]): string {
  const header = 'Timestamp,Host,Band,RSRP_dBm,RSRQ_dB,SINR_dB,eNodeB,PCI,WAN_IP,EU_Frankfurt_ms';
  const sorted = [...records].sort((a, b) => a.timestamp - b.timestamp);
  const lines = [header];

  for (const rec of sorted) {
    const isoTime = Number.isFinite(rec.timestamp) ? new Date(rec.timestamp).toISOString() : '';
    const row = [
      csvEscape(isoTime),
      csvEscape(rec.host),
      csvEscape(rec.band),
      csvEscape(rec.rsrp),
      csvEscape(rec.rsrq),
      csvEscape(rec.sinr),
      csvEscape(rec.enodebId),
      csvEscape(rec.pci),
      csvEscape(rec.wanIp),
      csvEscape(rec.euPingMs ?? null),
    ].join(',');
    lines.push(row);
  }

  return `\uFEFF${lines.join('\n')}`;
}

class TelemetryDatabase {
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private memoryFallback: TelemetryRecord[] = [];
  private useMemoryOnly = false;
  private writesSincePrune = 0;

  private isIndexedDbAvailable(): boolean {
    return !this.useMemoryOnly && typeof indexedDB !== 'undefined' && indexedDB !== null;
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (!this.isIndexedDbAvailable()) {
      return Promise.resolve(null);
    }
    if (this.dbPromise) {
      return this.dbPromise;
    }

    this.dbPromise = new Promise<IDBDatabase | null>((resolve) => {
      try {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            const store = db.createObjectStore(STORE_NAME, { keyPath: 'timestamp' });
            store.createIndex(HOST_INDEX, 'host', { unique: false });
          } else {
            const store = request.transaction?.objectStore(STORE_NAME);
            if (store && !store.indexNames.contains(HOST_INDEX)) {
              store.createIndex(HOST_INDEX, 'host', { unique: false });
            }
          }
        };

        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            this.dbPromise = null;
          };
          resolve(db);
        };

        request.onerror = () => {
          this.useMemoryOnly = true;
          this.dbPromise = null;
          resolve(null);
        };

        request.onblocked = () => {
          resolve(null);
        };
      } catch {
        this.useMemoryOnly = true;
        this.dbPromise = null;
        resolve(null);
      }
    });

    return this.dbPromise;
  }

  private pruneMemory(cutoff: number): void {
    if (this.memoryFallback.length === 0) return;
    this.memoryFallback = this.memoryFallback.filter((r) => r.timestamp >= cutoff);
  }

  private async pruneIndexedDb(db: IDBDatabase, cutoff: number): Promise<void> {
    if (typeof IDBKeyRange === 'undefined') return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.delete(IDBKeyRange.upperBound(cutoff, true));
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async recordSample(rec: TelemetryRecord): Promise<void> {
    const cleanRecord: TelemetryRecord = {
      timestamp: Number.isFinite(rec.timestamp) ? Math.trunc(rec.timestamp) : Date.now(),
      host: normalizeHost(rec.host),
      rsrp: typeof rec.rsrp === 'number' && Number.isFinite(rec.rsrp) ? rec.rsrp : null,
      rsrq: typeof rec.rsrq === 'number' && Number.isFinite(rec.rsrq) ? rec.rsrq : null,
      sinr: typeof rec.sinr === 'number' && Number.isFinite(rec.sinr) ? rec.sinr : null,
      band: (rec.band ?? '').trim(),
      enodebId:
        typeof rec.enodebId === 'number' && Number.isFinite(rec.enodebId) ? rec.enodebId : null,
      pci: typeof rec.pci === 'number' && Number.isFinite(rec.pci) ? rec.pci : null,
      wanIp: rec.wanIp ? rec.wanIp.trim() : null,
      euPingMs:
        typeof rec.euPingMs === 'number' && Number.isFinite(rec.euPingMs) && rec.euPingMs >= 0
          ? round1(rec.euPingMs)
          : null,
    };

    const shouldPrune = ++this.writesSincePrune >= PRUNE_EVERY_N_WRITES;
    if (shouldPrune) {
      this.writesSincePrune = 0;
    }
    const cutoff = Date.now() - RETENTION_MS;

    const db = await this.openDb();
    if (!db) {
      const idx = this.memoryFallback.findIndex((r) => r.timestamp === cleanRecord.timestamp);
      if (idx >= 0) {
        this.memoryFallback[idx] = cleanRecord;
      } else {
        this.memoryFallback.push(cleanRecord);
      }
      if (shouldPrune) {
        this.pruneMemory(cutoff);
      }
      return;
    }

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        store.put(cleanRecord);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });

    if (shouldPrune) {
      await this.pruneIndexedDb(db, cutoff);
    }
  }

  async getHistory(host: string, windowHours: 1 | 6 | 24): Promise<TelemetryRecord[]> {
    const cleanHost = normalizeHost(host);
    const cutoff = Date.now() - windowHours * 60 * 60 * 1000;

    const db = await this.openDb();
    if (!db) {
      return this.memoryFallback
        .filter((r) => r.host === cleanHost && r.timestamp >= cutoff)
        .sort((a, b) => a.timestamp - b.timestamp)
        .map((r) => ({ ...r }));
    }

    return new Promise<TelemetryRecord[]>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const index = store.index(HOST_INDEX);
        const request = index.getAll(cleanHost);

        request.onsuccess = () => {
          const all = (request.result as TelemetryRecord[] | undefined) ?? [];
          const filtered = all
            .filter((r) => r && typeof r.timestamp === 'number' && r.timestamp >= cutoff)
            .sort((a, b) => a.timestamp - b.timestamp);
          resolve(filtered);
        };

        request.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  async getHourlySummary(host: string): Promise<HourlyBucket[]> {
    const records = await this.getHistory(host, 24);
    return computeHourlySummary(records);
  }

  async getCount(host: string): Promise<number> {
    const records = await this.getHistory(host, 24);
    return records.length;
  }

  async clearHistory(host?: string): Promise<void> {
    const cleanHost = host ? normalizeHost(host) : undefined;
    const db = await this.openDb();

    if (!db) {
      if (!cleanHost) {
        this.memoryFallback = [];
      } else {
        this.memoryFallback = this.memoryFallback.filter((r) => r.host !== cleanHost);
      }
      return;
    }

    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);

        if (!cleanHost) {
          store.clear();
        } else {
          const index = store.index(HOST_INDEX);
          const cursorReq = index.openCursor(cleanHost);
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (cursor) {
              cursor.delete();
              cursor.continue();
            }
          };
        }

        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async exportHistoryCsv(
    host: string,
    windowHours: 1 | 6 | 24 = 24
  ): Promise<{ ok: boolean; count: number; error?: string }> {
    const records = await this.getHistory(host, windowHours);
    if (records.length === 0) {
      return {
        ok: false,
        count: 0,
        error: 'لا توجد عينات مسجلة للتصدير في هذه الفترة الزمنية.',
      };
    }

    const csv = formatHistoryCsv(records);
    const safeHost = normalizeHost(host).replace(/[^a-zA-Z0-9.-]/g, '_');
    const dateStamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
    const filename = `huawei-telemetry-${safeHost}-${windowHours}h-${dateStamp}.csv`;

    if (isNativeAndroid()) {
      try {
        const res = await HuaweiNet.shareTextFile({
          filename,
          content: csv,
          mimeType: 'text/csv;charset=utf-8',
          title: 'تصدير سجل إشارة الراوتر (24 ساعة)',
        });
        return {
          ok: Boolean(res?.ok),
          count: records.length,
          error: res?.ok ? undefined : 'فشل مشاركة ملف CSV عبر النظام.',
        };
      } catch (err) {
        return {
          ok: false,
          count: records.length,
          error: err instanceof Error ? err.message : 'فشل مشاركة ملف CSV.',
        };
      }
    }

    if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
      return {
        ok: false,
        count: records.length,
        error: 'التنزيل غير مدعوم في هذه البيئة.',
      };
    }

    try {
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore revoke failures
        }
      }, 10_000);
      return { ok: true, count: records.length };
    } catch (err) {
      return {
        ok: false,
        count: records.length,
        error: err instanceof Error ? err.message : 'تعذر تنزيل ملف CSV.',
      };
    }
  }
}

export const telemetryDb = new TelemetryDatabase();
