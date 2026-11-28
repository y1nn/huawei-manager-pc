/**
 * Honest, Opt-In Router Automation Service & Field Signal Logger.
 * - ZERO module-level setInterval timers (explicit `start()` / `stop()` / `onTelemetryTick()`).
 * - All destructive automations default to `enabled: false`.
 * - No fake `triggerOnLowSpeed`; Smart IP Renewal measures REAL internet latency via `pingTarget`.
 * - Fixes custom-days empty infinite reboot loop (`calculateNextReboot` returns `null`).
 * - Field Signal Logger capped at 1,000 samples (ring buffer), flushed on stop, and exports CSV
 *   natively via `HuaweiNet.shareTextFile` on Android or delayed-revoke Blob on Web.
 * - Independent per-key schema-validated `localStorage` persistence.
 */

import { useSyncExternalStore } from 'react';
import type { SignalInfo } from '../api/types';
import {
  connectionStore,
  getActiveRouterClient,
  telemetryStore,
  toast,
  type TelemetryState,
} from '../core/state/appStore';
import { HuaweiNet, isNativeAndroid } from '../core/transport/nativeNet';
import { decodeTowerCell } from './bandInfo';
import { isValidIpv4 } from './ipHunterService';
import { pingTarget, type PingTargetInput } from './pingDiagnostics';

// ============================================================================
// 1. Types & Interfaces
// ============================================================================

export type ScheduleRepeatType = 'daily' | 'workdays' | 'weekends' | 'custom';

export interface RebootScheduleConfig {
  enabled: boolean;
  time: string; // HH:MM (24-hour)
  repeat: ScheduleRepeatType;
  selectedDays: number[]; // 0=Sun .. 6=Sat
  lastRebootTime: string | null;
}

export type IpRenewalReason = 'high_ping' | 'disconnect' | 'manual' | 'schedule';

export interface IpRenewalLog {
  id: string;
  timestamp: string;
  timeFormatted: string;
  dateFormatted: string;
  oldIp: string;
  newIp: string;
  reason: IpRenewalReason;
  reasonText: string;
  success: boolean;
  durationMs: number;
}

export interface IpRenewalConfig {
  enabled: boolean;
  triggerOnHighPing: boolean;
  pingThresholdMs: number; // e.g. 160 ms
  highPingDurationSec: number; // e.g. 30 s
  triggerOnDisconnect: boolean;
  cooldownMinutes: number; // e.g. 5 min
  probeHost: string; // Default '1.1.1.1' (allowlisted real internet host)
  probePort: number; // Default 443
}

export interface SignalLogEntry {
  id: string;
  timestamp: string;
  timeFormatted: string;
  dateFormatted: string;
  networkType: string;
  band: string;
  earfcn: string;
  cellId: string;
  enodebId: string;
  shortCellId: string;
  pci: string;
  rsrp: number | null;
  sinr: number | null;
  rsrq: number | null;
  rssi: number | null;
  txpower: number | null;
  nrRsrp?: number;
  nrSinr?: number;
  nrRsrq?: number;
  nrBand?: string;
  nrEarfcn?: string;
}

export interface SignalLoggerConfig {
  isRecording: boolean;
  intervalSec: number; // 2, 5, 10, 30, 60
  maxRecords: number; // Capped at 1000
}

export interface AutomationSnapshot {
  isStarted: boolean;

  // Scheduled Reboot
  rebootConfig: RebootScheduleConfig;
  nextRebootCountdown: string;
  nextRebootDate: string | null;
  nextRebootTimestamp: number | null;
  isRebooting: boolean;

  // Smart IP Renewal
  ipRenewalConfig: IpRenewalConfig;
  currentWanIp: string;
  currentPing: number | null;
  pingHistory: { time: string; ping: number | null }[];
  isRenewingIp: boolean;
  ipRenewalLogs: IpRenewalLog[];
  cooldownRemainingSec: number;

  // Field Signal Logger
  signalLoggerConfig: SignalLoggerConfig;
  isRecordingSignal: boolean;
  signalSampleCount: number;
  recentSignalLogs: SignalLogEntry[];
}

// ============================================================================
// 2. Constants & Defaults (Strictly Opt-In)
// ============================================================================

const MAX_SIGNAL_LOGS = 1000;
const MAX_IP_LOGS = 50;
const HEALTH_PROBE_INTERVAL_MS = 10_000;
const SIGNAL_SAVE_DEBOUNCE_MS = 2000;

const STORAGE_KEYS = {
  REBOOT_CONFIG: 'hmanager_auto_reboot_config_v2',
  IP_CONFIG: 'hmanager_auto_ip_config_v2',
  IP_LOGS: 'hmanager_auto_ip_logs_v2',
  SIGNAL_CONFIG: 'hmanager_signal_logger_config_v2',
  SIGNAL_LOGS: 'hmanager_signal_logs_v2',
  LAST_REBOOT: 'hmanager_last_reboot_time_v2',
  LAST_RENEWAL: 'hmanager_last_ip_renewal_time_v2',
} as const;

const DEFAULT_REBOOT_CONFIG: RebootScheduleConfig = {
  enabled: false, // Strictly opt-in
  time: '04:00',
  repeat: 'daily',
  selectedDays: [0, 1, 2, 3, 4, 5, 6],
  lastRebootTime: null,
};

const DEFAULT_IP_CONFIG: IpRenewalConfig = {
  enabled: false, // Strictly opt-in
  triggerOnHighPing: true,
  pingThresholdMs: 160,
  highPingDurationSec: 30,
  triggerOnDisconnect: true,
  cooldownMinutes: 5,
  probeHost: '1.1.1.1',
  probePort: 443,
};

const DEFAULT_SIGNAL_CONFIG: SignalLoggerConfig = {
  isRecording: false,
  intervalSec: 5,
  maxRecords: MAX_SIGNAL_LOGS,
};

// ============================================================================
// 3. Independent Per-Key Schema-Validated Persistence
// ============================================================================

function readJsonSafe(key: string): unknown {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJsonSafe(key: string, value: unknown): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

function loadRebootConfig(): RebootScheduleConfig {
  const parsed = readJsonSafe(STORAGE_KEYS.REBOOT_CONFIG);
  const lastRebootRaw =
    typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEYS.LAST_REBOOT) : null;

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ...DEFAULT_REBOOT_CONFIG, lastRebootTime: lastRebootRaw || null };
  }

  const obj = parsed as Record<string, unknown>;
  const validRepeats: ScheduleRepeatType[] = ['daily', 'workdays', 'weekends', 'custom'];
  const repeat = validRepeats.includes(obj.repeat as ScheduleRepeatType)
    ? (obj.repeat as ScheduleRepeatType)
    : DEFAULT_REBOOT_CONFIG.repeat;

  const timeStr =
    typeof obj.time === 'string' && /^\d{2}:\d{2}$/.test(obj.time.trim())
      ? obj.time.trim()
      : DEFAULT_REBOOT_CONFIG.time;

  const selectedDays = Array.isArray(obj.selectedDays)
    ? Array.from(
        new Set(
          obj.selectedDays.filter(
            (d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6
          )
        )
      )
    : [...DEFAULT_REBOOT_CONFIG.selectedDays];

  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : false,
    time: timeStr,
    repeat,
    selectedDays,
    lastRebootTime:
      lastRebootRaw || (typeof obj.lastRebootTime === 'string' ? obj.lastRebootTime : null),
  };
}

function loadIpRenewalConfig(): IpRenewalConfig {
  const parsed = readJsonSafe(STORAGE_KEYS.IP_CONFIG);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ...DEFAULT_IP_CONFIG };
  }
  const obj = parsed as Record<string, unknown>;
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : false,
    triggerOnHighPing:
      typeof obj.triggerOnHighPing === 'boolean'
        ? obj.triggerOnHighPing
        : DEFAULT_IP_CONFIG.triggerOnHighPing,
    pingThresholdMs:
      typeof obj.pingThresholdMs === 'number' && Number.isFinite(obj.pingThresholdMs)
        ? Math.max(40, Math.min(2000, Math.round(obj.pingThresholdMs)))
        : DEFAULT_IP_CONFIG.pingThresholdMs,
    highPingDurationSec:
      typeof obj.highPingDurationSec === 'number' && Number.isFinite(obj.highPingDurationSec)
        ? Math.max(10, Math.min(600, Math.round(obj.highPingDurationSec)))
        : DEFAULT_IP_CONFIG.highPingDurationSec,
    triggerOnDisconnect:
      typeof obj.triggerOnDisconnect === 'boolean'
        ? obj.triggerOnDisconnect
        : DEFAULT_IP_CONFIG.triggerOnDisconnect,
    cooldownMinutes:
      typeof obj.cooldownMinutes === 'number' && Number.isFinite(obj.cooldownMinutes)
        ? Math.max(1, Math.min(120, Math.round(obj.cooldownMinutes)))
        : DEFAULT_IP_CONFIG.cooldownMinutes,
    probeHost:
      typeof obj.probeHost === 'string' && obj.probeHost.trim()
        ? obj.probeHost.trim()
        : DEFAULT_IP_CONFIG.probeHost,
    probePort:
      typeof obj.probePort === 'number' && Number.isInteger(obj.probePort) && obj.probePort >= 1 && obj.probePort <= 65535
        ? obj.probePort
        : DEFAULT_IP_CONFIG.probePort,
  };
}

function loadIpRenewalLogs(): IpRenewalLog[] {
  const parsed = readJsonSafe(STORAGE_KEYS.IP_LOGS);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (item): item is IpRenewalLog =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as IpRenewalLog).id === 'string' &&
        typeof (item as IpRenewalLog).timestamp === 'string'
    )
    .slice(0, MAX_IP_LOGS);
}

function loadSignalLoggerConfig(): SignalLoggerConfig {
  const parsed = readJsonSafe(STORAGE_KEYS.SIGNAL_CONFIG);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ...DEFAULT_SIGNAL_CONFIG };
  }
  const obj = parsed as Record<string, unknown>;
  return {
    // Never auto-claim recording is active on cold reload until user starts it
    isRecording: false,
    intervalSec:
      typeof obj.intervalSec === 'number' && Number.isFinite(obj.intervalSec)
        ? Math.max(2, Math.min(300, Math.round(obj.intervalSec)))
        : DEFAULT_SIGNAL_CONFIG.intervalSec,
    maxRecords:
      typeof obj.maxRecords === 'number' && Number.isFinite(obj.maxRecords)
        ? Math.max(50, Math.min(MAX_SIGNAL_LOGS, Math.round(obj.maxRecords)))
        : MAX_SIGNAL_LOGS,
  };
}

function loadSignalLogs(): SignalLogEntry[] {
  const parsed = readJsonSafe(STORAGE_KEYS.SIGNAL_LOGS);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter(
      (item): item is SignalLogEntry =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SignalLogEntry).id === 'string' &&
        typeof (item as SignalLogEntry).timestamp === 'string'
    )
    .slice(-MAX_SIGNAL_LOGS);
}

function loadLastRenewalTimestamp(): number {
  if (typeof localStorage === 'undefined') return 0;
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LAST_RENEWAL);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function formatBandTag(rawBand: string): string {
  const clean = (rawBand || '').trim();
  if (!clean || clean === '0') return '---';
  if (/^[BN]\d+/i.test(clean)) return clean.toUpperCase();
  if (/^\d+$/.test(clean)) return `B${clean}`;
  return clean;
}

function csvEscape(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '""';
  const s = String(value).replace(/"/g, '""');
  return `"${s}"`;
}

// ============================================================================
// 4. AutomationService Implementation (Zero Module-Level Timers)
// ============================================================================

class AutomationService {
  private rebootConfig: RebootScheduleConfig;
  private ipRenewalConfig: IpRenewalConfig;
  private signalLoggerConfig: SignalLoggerConfig;

  private currentWanIp = '';
  private currentPing: number | null = null;
  private pingHistory: { time: string; ping: number | null }[] = [];
  private isRenewingIp = false;
  private isRebooting = false;
  private ipRenewalLogs: IpRenewalLog[];

  private signalLogs: SignalLogEntry[];
  private signalLogsDirty = false;
  private signalSaveTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSignalSampleAt = 0;

  private isStarted = false;
  private countdownTimer: ReturnType<typeof setTimeout> | null = null;
  private unsubTelemetry: (() => void) | null = null;
  private unsubConnection: (() => void) | null = null;
  private probeAbortController: AbortController | null = null;

  private isProbingHealth = false;
  private lastHealthProbeAt = 0;
  private highPingAccumSec = 0;
  private consecutiveDisconnectProbes = 0;
  private lastRenewalTimestamp: number;

  private nextRebootTimestamp: number | null = null;
  private nextRebootCountdown = 'معطل';
  private nextRebootDate: string | null = null;

  private listeners = new Set<() => void>();
  private snapshot: AutomationSnapshot;

  constructor() {
    this.rebootConfig = loadRebootConfig();
    this.ipRenewalConfig = loadIpRenewalConfig();
    this.ipRenewalLogs = loadIpRenewalLogs();
    this.signalLoggerConfig = loadSignalLoggerConfig();
    this.signalLogs = loadSignalLogs();
    this.lastRenewalTimestamp = loadLastRenewalTimestamp();

    this.calculateNextReboot();
    this.snapshot = this.buildSnapshot();
    // NO setInterval here — strictly started via explicit start() / onTelemetryTick()
  }

  // --------------------------------------------------------------------------
  // useSyncExternalStore API
  // --------------------------------------------------------------------------

  public subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  public getSnapshot = (): AutomationSnapshot => this.snapshot;

  private buildSnapshot(): AutomationSnapshot {
    const cooldownMs = this.ipRenewalConfig.cooldownMinutes * 60_000;
    const elapsed = Date.now() - this.lastRenewalTimestamp;
    const cooldownRemainingSec =
      this.lastRenewalTimestamp > 0 ? Math.max(0, Math.ceil((cooldownMs - elapsed) / 1000)) : 0;

    return {
      isStarted: this.isStarted,
      rebootConfig: { ...this.rebootConfig, selectedDays: [...this.rebootConfig.selectedDays] },
      nextRebootCountdown: this.nextRebootCountdown,
      nextRebootDate: this.nextRebootDate,
      nextRebootTimestamp: this.nextRebootTimestamp,
      isRebooting: this.isRebooting,

      ipRenewalConfig: { ...this.ipRenewalConfig },
      currentWanIp: this.currentWanIp,
      currentPing: this.currentPing,
      pingHistory: this.pingHistory.slice(),
      isRenewingIp: this.isRenewingIp,
      ipRenewalLogs: this.ipRenewalLogs.slice(),
      cooldownRemainingSec,

      signalLoggerConfig: { ...this.signalLoggerConfig },
      isRecordingSignal: this.signalLoggerConfig.isRecording,
      signalSampleCount: this.signalLogs.length,
      recentSignalLogs: this.signalLogs.slice(-20).reverse(),
    };
  }

  private commit(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('[Automation] listener error:', err);
      }
    }
  }

  // --------------------------------------------------------------------------
  // Explicit Session Lifecycle (`start` / `stop` / `onTelemetryTick`)
  // --------------------------------------------------------------------------

  private isLiveAuthenticated(): boolean {
    const conn = connectionStore.getSnapshot();
    return conn.mode === 'live' && conn.phase === 'AUTHENTICATED';
  }

  public start(): void {
    if (this.isStarted) return;
    this.isStarted = true;

    this.unsubTelemetry = telemetryStore.subscribe(() => {
      this.onTelemetryTick(telemetryStore.getSnapshot());
    });

    this.unsubConnection = connectionStore.subscribe(() => {
      if (!this.isLiveAuthenticated()) {
        this.probeAbortController?.abort();
        this.highPingAccumSec = 0;
        this.consecutiveDisconnectProbes = 0;
      }
      this.scheduleCountdownTick();
    });

    this.scheduleCountdownTick();
    this.onTelemetryTick(telemetryStore.getSnapshot());
    this.commit();
  }

  public stop(): void {
    if (!this.isStarted) return;
    this.isStarted = false;

    this.clearCountdownTimer();
    this.unsubTelemetry?.();
    this.unsubTelemetry = null;
    this.unsubConnection?.();
    this.unsubConnection = null;

    this.probeAbortController?.abort();
    this.probeAbortController = null;

    if (this.signalLoggerConfig.isRecording) {
      this.signalLoggerConfig = { ...this.signalLoggerConfig, isRecording: false };
      writeJsonSafe(STORAGE_KEYS.SIGNAL_CONFIG, this.signalLoggerConfig);
    }
    this.flushSignalLogsNow();
    this.commit();
  }

  /**
   * Driven by the active authenticated telemetry feed (zero duplicate router GETs).
   */
  public onTelemetryTick(telemetry: TelemetryState): void {
    const conn = connectionStore.getSnapshot();
    let changed = false;

    if (telemetry.wanIp && telemetry.wanIp !== this.currentWanIp) {
      this.currentWanIp = telemetry.wanIp;
      changed = true;
    }

    // 1. Field Signal Logger (works in Live Authenticated and Demo for inspection)
    if (
      this.signalLoggerConfig.isRecording &&
      telemetry.signal &&
      (conn.phase === 'AUTHENTICATED' || conn.phase === 'DEMO')
    ) {
      const now = Date.now();
      const intervalMs = Math.max(2000, this.signalLoggerConfig.intervalSec * 1000);
      if (now - this.lastSignalSampleAt >= intervalMs) {
        this.lastSignalSampleAt = now;
        this.appendSignalSample(telemetry.signal);
        changed = false; // appendSignalSample already committed
      }
    }

    // 2. Scheduled Reboot check (STRICTLY Live + Authenticated only)
    if (this.isLiveAuthenticated() && this.rebootConfig.enabled && this.nextRebootTimestamp !== null) {
      if (Date.now() >= this.nextRebootTimestamp && !this.isRebooting) {
        void this.executeScheduledReboot();
      }
    }

    // 3. Smart IP Renewal real internet health check (STRICTLY Live + Authenticated + Opt-In)
    if (
      this.isLiveAuthenticated() &&
      this.ipRenewalConfig.enabled &&
      !this.isRenewingIp &&
      !this.isProbingHealth
    ) {
      const now = Date.now();
      if (now - this.lastHealthProbeAt >= HEALTH_PROBE_INTERVAL_MS) {
        void this.runInternetHealthProbe();
      }
    }

    if (changed) {
      this.commit();
    }
  }

  private clearCountdownTimer(): void {
    if (this.countdownTimer !== null) {
      clearTimeout(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private scheduleCountdownTick(): void {
    this.clearCountdownTimer();
    if (!this.isStarted || !this.rebootConfig.enabled || this.nextRebootTimestamp === null) {
      return;
    }

    this.countdownTimer = setTimeout(() => {
      this.countdownTimer = null;
      this.updateCountdown();
      this.scheduleCountdownTick();
    }, 1000);
  }

  // --------------------------------------------------------------------------
  // 5. Scheduled Reboot Engine (Opt-In, Infinite-Loop Fixed)
  // --------------------------------------------------------------------------

  public updateRebootConfig(partial: Partial<RebootScheduleConfig>): void {
    this.rebootConfig = {
      ...this.rebootConfig,
      ...partial,
    };
    writeJsonSafe(STORAGE_KEYS.REBOOT_CONFIG, this.rebootConfig);
    this.calculateNextReboot();
    this.scheduleCountdownTick();
    this.commit();
  }

  /**
   * Computes next scheduled reboot timestamp, returning `null` cleanly when disabled
   * or when `repeat === 'custom'` has `selectedDays.length === 0`.
   */
  public calculateNextReboot(): number | null {
    if (!this.rebootConfig.enabled) {
      this.nextRebootTimestamp = null;
      this.nextRebootCountdown = 'معطل';
      this.nextRebootDate = null;
      return null;
    }

    if (this.rebootConfig.repeat === 'custom' && this.rebootConfig.selectedDays.length === 0) {
      this.nextRebootTimestamp = null;
      this.nextRebootCountdown = 'اختر يوماً واحداً على الأقل';
      this.nextRebootDate = null;
      return null;
    }

    const [hoursStr, minutesStr] = this.rebootConfig.time.split(':');
    const targetHour = Math.max(0, Math.min(23, parseInt(hoursStr, 10) || 0));
    const targetMinute = Math.max(0, Math.min(59, parseInt(minutesStr, 10) || 0));

    const now = new Date();
    for (let dayOffset = 0; dayOffset <= 14; dayOffset++) {
      const candidate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + dayOffset,
        targetHour,
        targetMinute,
        0,
        0
      );

      if (candidate.getTime() <= now.getTime()) {
        continue;
      }

      const dow = candidate.getDay();
      let allowed = false;
      switch (this.rebootConfig.repeat) {
        case 'daily':
          allowed = true;
          break;
        case 'workdays':
          allowed = dow >= 0 && dow <= 4;
          break;
        case 'weekends':
          allowed = dow === 5 || dow === 6;
          break;
        case 'custom':
          allowed = this.rebootConfig.selectedDays.includes(dow);
          break;
      }

      if (allowed) {
        this.nextRebootTimestamp = candidate.getTime();
        this.nextRebootDate = this.formatNextRebootDate(candidate);
        this.updateCountdown(false);
        return this.nextRebootTimestamp;
      }
    }

    // No valid day found within 14 days — explicitly clear timestamp to prevent any loop
    this.nextRebootTimestamp = null;
    this.nextRebootCountdown = 'غير مجدول';
    this.nextRebootDate = null;
    return null;
  }

  private formatNextRebootDate(date: Date): string {
    const daysAr = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const dayName = daysAr[date.getDay()];
    const dateStr = `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, '0')}/${String(date.getDate()).padStart(2, '0')}`;

    const now = new Date();
    const isToday =
      date.getDate() === now.getDate() &&
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear();
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const isTomorrow =
      date.getDate() === tomorrow.getDate() &&
      date.getMonth() === tomorrow.getMonth() &&
      date.getFullYear() === tomorrow.getFullYear();

    const prefix = isToday ? 'اليوم' : isTomorrow ? 'غداً' : `${dayName} (${dateStr})`;
    return `${prefix} الساعة ${this.rebootConfig.time}`;
  }

  private updateCountdown(shouldCommit = true): void {
    if (!this.rebootConfig.enabled || this.nextRebootTimestamp === null) {
      const nextText =
        this.rebootConfig.enabled &&
        this.rebootConfig.repeat === 'custom' &&
        this.rebootConfig.selectedDays.length === 0
          ? 'اختر يوماً واحداً على الأقل'
          : 'معطل';
      if (this.nextRebootCountdown !== nextText) {
        this.nextRebootCountdown = nextText;
        if (shouldCommit) this.commit();
      }
      return;
    }

    const diff = Math.max(0, this.nextRebootTimestamp - Date.now());
    if (diff === 0) {
      if (this.isLiveAuthenticated()) {
        void this.executeScheduledReboot();
      } else {
        // Advance schedule safely if router is offline / demo so it never loops
        this.calculateNextReboot();
        if (shouldCommit) this.commit();
      }
      return;
    }

    const totalSec = Math.floor(diff / 1000);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const formatted = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

    if (formatted !== this.nextRebootCountdown) {
      this.nextRebootCountdown = formatted;
      if (shouldCommit) this.commit();
    }
  }

  private async executeScheduledReboot(): Promise<void> {
    if (this.isRebooting || !this.isLiveAuthenticated()) return;
    this.isRebooting = true;
    // Clear current trigger timestamp immediately before awaiting to guarantee no re-entry
    this.nextRebootTimestamp = null;
    this.commit();

    const stamp = new Date().toLocaleString('ar-IQ');
    this.rebootConfig = { ...this.rebootConfig, lastRebootTime: stamp };
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(STORAGE_KEYS.LAST_REBOOT, stamp);
      } catch {
        // ignore
      }
    }
    writeJsonSafe(STORAGE_KEYS.REBOOT_CONFIG, this.rebootConfig);

    try {
      const res = await getActiveRouterClient().reboot();
      if (res.ok) {
        toast.info('إعادة التشغيل المجدولة', 'تم إرسال أمر إعادة تشغيل الراوتر بنجاح.');
      } else if (res.error) {
        toast.error('فشلت إعادة التشغيل المجدولة', res.error);
      }
    } catch {
      // Router dropping connection during reboot is expected
    } finally {
      this.isRebooting = false;
      this.calculateNextReboot();
      this.scheduleCountdownTick();
      this.commit();
    }
  }

  public async triggerManualReboot(): Promise<boolean> {
    if (this.isRebooting) return false;
    const conn = connectionStore.getSnapshot();
    if (conn.mode === 'live' && conn.phase !== 'AUTHENTICATED') {
      toast.warning('تعذر إعادة التشغيل', 'يجب تسجيل الدخول إلى الراوتر أولاً.');
      return false;
    }

    this.isRebooting = true;
    this.commit();

    try {
      const res = await getActiveRouterClient().reboot();
      if (res.ok) {
        const stamp = new Date().toLocaleString('ar-IQ');
        this.rebootConfig = { ...this.rebootConfig, lastRebootTime: stamp };
        if (typeof localStorage !== 'undefined') {
          try {
            localStorage.setItem(STORAGE_KEYS.LAST_REBOOT, stamp);
          } catch {
            // ignore
          }
        }
        writeJsonSafe(STORAGE_KEYS.REBOOT_CONFIG, this.rebootConfig);
        toast.success('إعادة تشغيل الراوتر', 'تم إرسال أمر إعادة التشغيل بنجاح.');
      } else {
        toast.error('فشلت إعادة التشغيل', res.error || 'رفض الراوتر طلب إعادة التشغيل');
      }
      return res.ok;
    } catch {
      return false;
    } finally {
      this.isRebooting = false;
      this.calculateNextReboot();
      this.commit();
    }
  }

  // --------------------------------------------------------------------------
  // 6. Smart IP Renewal (Real Internet TCP Ping — Zero Fake Fallbacks)
  // --------------------------------------------------------------------------

  public updateIpRenewalConfig(partial: Partial<IpRenewalConfig>): void {
    this.ipRenewalConfig = {
      ...this.ipRenewalConfig,
      ...partial,
    };
    writeJsonSafe(STORAGE_KEYS.IP_CONFIG, this.ipRenewalConfig);
    if (!this.ipRenewalConfig.enabled) {
      this.highPingAccumSec = 0;
      this.consecutiveDisconnectProbes = 0;
    }
    this.commit();
  }

  public async runInternetHealthProbe(): Promise<number | null> {
    if (this.isProbingHealth) return this.currentPing;
    this.isProbingHealth = true;
    this.lastHealthProbeAt = Date.now();

    const controller = new AbortController();
    this.probeAbortController = controller;

    const target: PingTargetInput = {
      id: this.ipRenewalConfig.probeHost === '1.1.1.1' ? 'dns_cloudflare' : 'eu_frankfurt_aws',
      host: this.ipRenewalConfig.probeHost || '1.1.1.1',
      port: this.ipRenewalConfig.probePort || 443,
    };

    try {
      const result = await pingTarget(target, controller.signal);
      if (controller.signal.aborted) return this.currentPing;

      const timeStr = new Date().toLocaleTimeString('ar-IQ', { hour12: false });

      if (result.ok && result.latencyMs !== null) {
        this.currentPing = result.latencyMs;
        this.consecutiveDisconnectProbes = 0;
        this.pingHistory = [...this.pingHistory, { time: timeStr, ping: result.latencyMs }].slice(
          -25
        );
      } else {
        this.currentPing = null;
        this.consecutiveDisconnectProbes++;
        this.pingHistory = [...this.pingHistory, { time: timeStr, ping: null }].slice(-25);
      }

      this.commit();

      // Evaluate automated triggers strictly when Live + Authenticated + Opt-In
      if (this.isLiveAuthenticated() && this.ipRenewalConfig.enabled && !this.isRenewingIp) {
        const cooldownMs = this.ipRenewalConfig.cooldownMinutes * 60_000;
        const cooldownPassed = Date.now() - this.lastRenewalTimestamp >= cooldownMs;

        if (cooldownPassed) {
          // Trigger 1: Real internet disconnect (2 consecutive failed probes)
          if (this.ipRenewalConfig.triggerOnDisconnect && this.consecutiveDisconnectProbes >= 2) {
            this.consecutiveDisconnectProbes = 0;
            this.highPingAccumSec = 0;
            void this.renewIp('disconnect');
            return this.currentPing;
          }

          // Trigger 2: Sustained high internet ping
          if (
            this.ipRenewalConfig.triggerOnHighPing &&
            this.currentPing !== null &&
            this.currentPing > this.ipRenewalConfig.pingThresholdMs
          ) {
            this.highPingAccumSec += HEALTH_PROBE_INTERVAL_MS / 1000;
            if (this.highPingAccumSec >= this.ipRenewalConfig.highPingDurationSec) {
              this.highPingAccumSec = 0;
              void this.renewIp('high_ping');
              return this.currentPing;
            }
          } else {
            this.highPingAccumSec = Math.max(0, this.highPingAccumSec - 5);
          }
        }
      }

      return this.currentPing;
    } finally {
      if (this.probeAbortController === controller) {
        this.probeAbortController = null;
      }
      this.isProbingHealth = false;
    }
  }

  public async renewIp(
    reason: IpRenewalReason = 'manual',
    reasonText?: string
  ): Promise<{ success: boolean; oldIp: string; newIp: string }> {
    if (this.isRenewingIp) {
      return { success: false, oldIp: this.currentWanIp || '---', newIp: this.currentWanIp || '---' };
    }

    const conn = connectionStore.getSnapshot();
    if (conn.mode === 'live' && conn.phase !== 'AUTHENTICATED') {
      toast.warning('تعذر تجديد الـ IP', 'يجب تسجيل الدخول إلى الراوتر أولاً.');
      return { success: false, oldIp: this.currentWanIp || '---', newIp: '---' };
    }

    this.isRenewingIp = true;
    this.commit();

    const startMs = performance.now();
    const client = getActiveRouterClient();
    const oldIp = this.currentWanIp || telemetryStore.getSnapshot().wanIp || '---';
    let newIp = '';
    let success = false;

    const reasonsArabic: Record<IpRenewalReason, string> = {
      high_ping: `ارتفاع زمن الاستجابة الفعلي (> ${this.ipRenewalConfig.pingThresholdMs}ms)`,
      disconnect: 'انقطاع الوصول الفعلي للإنترنت',
      manual: 'طلب يدوي من المستخدم',
      schedule: 'تجديد دوري مجدول',
    };
    const finalReasonText = reasonText || reasonsArabic[reason] || 'تجديد عنوان الـ IP';

    try {
      const refreshRes = await client.refreshDataConnection();
      if (refreshRes.ok) {
        // Poll until ConnectionStatus === 901 (bounded timeout)
        const deadline = Date.now() + (conn.mode === 'demo' ? 1500 : 18_000);
        while (Date.now() < deadline) {
          try {
            const st = await client.getStatus();
            if (st.connectionStatus === 901) break;
          } catch {
            // Keep polling within bounded deadline
          }
          await new Promise((r) => setTimeout(r, conn.mode === 'demo' ? 250 : 1200));
        }

        // Fetch verified WAN IP
        let fetchedIp = '';
        try {
          fetchedIp = (await client.getWanIp()).trim();
        } catch {
          // Try device info fallback
        }
        if (!isValidIpv4(fetchedIp)) {
          try {
            const info = await client.getDeviceInfo();
            fetchedIp = (info.wanIpAddress || '').trim();
          } catch {
            // Leave empty
          }
        }

        if (isValidIpv4(fetchedIp)) {
          newIp = fetchedIp;
          this.currentWanIp = fetchedIp;
          success = true;
        }
      }
    } catch {
      success = false;
    } finally {
      const durationMs = Math.round(performance.now() - startMs);
      this.lastRenewalTimestamp = Date.now();
      if (typeof localStorage !== 'undefined') {
        try {
          localStorage.setItem(STORAGE_KEYS.LAST_RENEWAL, String(this.lastRenewalTimestamp));
        } catch {
          // ignore
        }
      }

      const now = new Date();
      const logEntry: IpRenewalLog = {
        id: `ip_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: now.toISOString(),
        timeFormatted: now.toLocaleTimeString('ar-IQ', { hour12: false }),
        dateFormatted: `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`,
        oldIp,
        newIp: success ? newIp : 'فشل الجلب',
        reason,
        reasonText: finalReasonText,
        success,
        durationMs,
      };

      this.ipRenewalLogs = [logEntry, ...this.ipRenewalLogs].slice(0, MAX_IP_LOGS);
      writeJsonSafe(STORAGE_KEYS.IP_LOGS, this.ipRenewalLogs);

      this.isRenewingIp = false;
      this.highPingAccumSec = 0;
      this.consecutiveDisconnectProbes = 0;
      this.commit();

      if (success) {
        toast.success('تم تجديد الـ IP بنجاح', `العنوان الجديد: ${newIp}`);
      } else {
        toast.error('فشل تجديد الـ IP', 'لم يتمكن الراوتر من الحصول على عنوان WAN IP صالح.');
      }
    }

    return { success, oldIp, newIp: success ? newIp : '---' };
  }

  public clearIpRenewalLogs(): void {
    this.ipRenewalLogs = [];
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(STORAGE_KEYS.IP_LOGS);
      } catch {
        // ignore
      }
    }
    this.commit();
  }

  // --------------------------------------------------------------------------
  // 7. Field Signal Logger (1,000-Sample Ring Buffer + Native Android CSV Share)
  // --------------------------------------------------------------------------

  public updateSignalLoggerConfig(partial: Partial<SignalLoggerConfig>): void {
    const prevRecording = this.signalLoggerConfig.isRecording;
    const nextMax =
      typeof partial.maxRecords === 'number' && Number.isFinite(partial.maxRecords)
        ? Math.max(50, Math.min(MAX_SIGNAL_LOGS, Math.round(partial.maxRecords)))
        : this.signalLoggerConfig.maxRecords;

    const nextInterval =
      typeof partial.intervalSec === 'number' && Number.isFinite(partial.intervalSec)
        ? Math.max(2, Math.min(300, Math.round(partial.intervalSec)))
        : this.signalLoggerConfig.intervalSec;

    const nextRecording =
      typeof partial.isRecording === 'boolean'
        ? partial.isRecording
        : this.signalLoggerConfig.isRecording;

    this.signalLoggerConfig = {
      isRecording: nextRecording,
      intervalSec: nextInterval,
      maxRecords: nextMax,
    };

    if (this.signalLogs.length > nextMax) {
      this.signalLogs = this.signalLogs.slice(-nextMax);
      this.signalLogsDirty = true;
    }

    writeJsonSafe(STORAGE_KEYS.SIGNAL_CONFIG, this.signalLoggerConfig);

    if (!prevRecording && nextRecording) {
      // Immediately record current telemetry snapshot if available
      const snap = telemetryStore.getSnapshot();
      if (snap.signal) {
        this.lastSignalSampleAt = Date.now();
        this.appendSignalSample(snap.signal);
        return;
      }
    } else if (prevRecording && !nextRecording) {
      // Always flush remaining samples when stopping
      this.flushSignalLogsNow();
    }

    this.commit();
  }

  public startSignalLogging(): void {
    this.updateSignalLoggerConfig({ isRecording: true });
  }

  public stopSignalLogging(): void {
    this.updateSignalLoggerConfig({ isRecording: false });
  }

  public recordSignalSample(sig: SignalInfo): void {
    this.appendSignalSample(sig);
  }

  private appendSignalSample(sig: SignalInfo): void {
    const now = new Date();
    const tower = decodeTowerCell(sig.cellId, sig.pci, sig.tac, sig.plmn);

    const entry: SignalLogEntry = {
      id: `sig_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: now.toISOString(),
      timeFormatted: now.toLocaleTimeString('ar-IQ', { hour12: false }),
      dateFormatted: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
      networkType: sig.networkType || 'UNKNOWN',
      band: formatBandTag(sig.band),
      earfcn: sig.arfcn || '---',
      cellId: sig.cellId || '---',
      enodebId: tower.enodebId > 0 ? String(tower.enodebId) : sig.enodebId || '---',
      shortCellId: tower.eci > 0 ? String(tower.sectorId) : sig.shortCellId || '---',
      pci: tower.pci !== null ? String(tower.pci) : sig.pci || '---',
      rsrp: Number.isFinite(sig.rsrp) && sig.rsrp < 0 ? sig.rsrp : null,
      sinr: Number.isFinite(sig.sinr) ? sig.sinr : null,
      rsrq: Number.isFinite(sig.rsrq) && sig.rsrq < 0 ? sig.rsrq : null,
      rssi: Number.isFinite(sig.rssi) && sig.rssi < 0 ? sig.rssi : null,
      txpower: Number.isFinite(sig.txpower) ? sig.txpower : null,
      nrRsrp: sig.nrRsrp,
      nrSinr: sig.nrSinr,
      nrRsrq: sig.nrRsrq,
      nrBand: sig.nrBand,
      nrEarfcn: sig.nrEarfcn,
    };

    const maxKeep = Math.min(MAX_SIGNAL_LOGS, this.signalLoggerConfig.maxRecords);
    this.signalLogs.push(entry);
    if (this.signalLogs.length > maxKeep) {
      this.signalLogs = this.signalLogs.slice(-maxKeep);
    }

    this.signalLogsDirty = true;
    this.scheduleSignalLogsSave();
    this.commit();
  }

  private scheduleSignalLogsSave(): void {
    if (this.signalSaveTimer !== null) return;
    this.signalSaveTimer = setTimeout(() => {
      this.signalSaveTimer = null;
      this.flushSignalLogsNow();
    }, SIGNAL_SAVE_DEBOUNCE_MS);
  }

  public flushSignalLogsNow(): void {
    if (this.signalSaveTimer !== null) {
      clearTimeout(this.signalSaveTimer);
      this.signalSaveTimer = null;
    }
    if (!this.signalLogsDirty) return;

    if (writeJsonSafe(STORAGE_KEYS.SIGNAL_LOGS, this.signalLogs)) {
      this.signalLogsDirty = false;
      return;
    }

    // Storage quota fallback: trim oldest half and retry once
    if (this.signalLogs.length > 100) {
      this.signalLogs = this.signalLogs.slice(-Math.floor(this.signalLogs.length / 2));
      if (writeJsonSafe(STORAGE_KEYS.SIGNAL_LOGS, this.signalLogs)) {
        this.signalLogsDirty = false;
      }
    }
  }

  public clearSignalLogs(): void {
    if (this.signalSaveTimer !== null) {
      clearTimeout(this.signalSaveTimer);
      this.signalSaveTimer = null;
    }
    this.signalLogs = [];
    this.signalLogsDirty = false;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.removeItem(STORAGE_KEYS.SIGNAL_LOGS);
      } catch {
        // ignore
      }
    }
    this.commit();
  }

  public getAllSignalLogs(): SignalLogEntry[] {
    return this.signalLogs.slice();
  }

  /**
   * Exports all recorded field signal samples to UTF-8 BOM CSV.
   * Uses `HuaweiNet.shareTextFile` on Capacitor Android and safe delayed-revoke Blob on Web.
   */
  public async exportSignalLogsCsv(): Promise<boolean> {
    this.flushSignalLogsNow();

    if (this.signalLogs.length === 0) {
      toast.warning('لا توجد عينات للتصدير', 'ابدأ تسجيل الإشارة أولاً لجمع البيانات.');
      return false;
    }

    const headers = [
      'Timestamp (ISO)',
      'Date',
      'Time',
      'Network Type',
      'Primary Band',
      'EARFCN / ARFCN',
      'Cell ID (Decimal)',
      'eNodeB / gNodeB ID',
      'Sector ID',
      'PCI',
      'RSRP (dBm)',
      'SINR (dB)',
      'RSRQ (dB)',
      'RSSI (dBm)',
      'Tx Power (dBm)',
      '5G NR Band',
      '5G NR RSRP (dBm)',
      '5G NR SINR (dB)',
      '5G NR RSRQ (dB)',
      '5G NR EARFCN',
    ];

    const rows = this.signalLogs.map((log) => [
      csvEscape(log.timestamp),
      csvEscape(log.dateFormatted),
      csvEscape(log.timeFormatted),
      csvEscape(log.networkType),
      csvEscape(log.band),
      csvEscape(log.earfcn),
      csvEscape(log.cellId),
      csvEscape(log.enodebId),
      csvEscape(log.shortCellId),
      csvEscape(log.pci),
      log.rsrp ?? '',
      log.sinr ?? '',
      log.rsrq ?? '',
      log.rssi ?? '',
      log.txpower ?? '',
      csvEscape(log.nrBand || ''),
      log.nrRsrp ?? '',
      log.nrSinr ?? '',
      log.nrRsrq ?? '',
      csvEscape(log.nrEarfcn || ''),
    ]);

    const csvContent =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');

    const now = new Date();
    const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const timeStr = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
    const filename = `HuaweiManager_SignalSurvey_${dateStr}_${timeStr}.csv`;

    if (isNativeAndroid()) {
      try {
        const res = await HuaweiNet.shareTextFile({
          filename,
          content: csvContent,
          mimeType: 'text/csv',
          title: 'تصدير سجل قياسات الإشارة (CSV)',
        });
        return Boolean(res?.ok);
      } catch (err) {
        toast.error(
          'فشل مشاركة ملف CSV',
          err instanceof Error ? err.message : 'تعذر تصدير الملف على أندرويد'
        );
        return false;
      }
    }

    if (typeof document === 'undefined' || typeof URL === 'undefined') {
      return false;
    }

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    // Delayed revoke so browsers finish starting the download cleanly
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 5000);

    toast.success('تم تصدير سجل الإشارة', `تم حفظ ${this.signalLogs.length} عينة في ${filename}`);
    return true;
  }
}

export const automationService = new AutomationService();

export function useAutomation(): AutomationSnapshot {
  return useSyncExternalStore(
    automationService.subscribe,
    automationService.getSnapshot,
    automationService.getSnapshot
  );
}
