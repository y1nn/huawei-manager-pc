import type { HuaweiAPI } from '../api/huaweiApi';
import type { SignalInfo } from '../api/types';

// ==========================================
// 1. تعريف واجهات وأنواع بيانات الأتمتة
// ==========================================

export type ScheduleRepeatType = 'daily' | 'workdays' | 'weekends' | 'custom';

export interface RebootScheduleConfig {
  enabled: boolean;
  time: string; // صيغة 24 ساعة HH:MM (مثال: "04:00")
  repeat: ScheduleRepeatType;
  selectedDays: number[]; // 0: الأحد, 1: الإثنين, 2: الثلاثاء, 3: الأربعاء, 4: الخميس, 5: الجمعة, 6: السبت
  lastRebootTime: string | null;
}

export type IpRenewalReason = 'high_ping' | 'disconnect' | 'low_speed' | 'manual' | 'schedule';

export interface IpRenewalLog {
  id: string;
  timestamp: string; // ISO
  timeFormatted: string; // HH:MM:SS
  dateFormatted: string; // YYYY-MM-DD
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
  pingThresholdMs: number; // مثلاً 150ms
  highPingDurationSec: number; // مثلاً 30 ثانية
  triggerOnDisconnect: boolean;
  triggerOnLowSpeed: boolean;
  lowSpeedThresholdKbps: number; // مثلاً 2000 (2 Mbps)
  cooldownMinutes: number; // فترة التهدئة بين محاولات التجديد (افتراضي 5 دقائق)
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
  rsrp: number;
  sinr: number;
  rsrq: number;
  rssi: number;
  txpower: number;
  nrRsrp?: number;
  nrSinr?: number;
  nrRsrq?: number;
  nrBand?: string;
  nrEarfcn?: string;
}

export interface SignalLoggerConfig {
  isRecording: boolean;
  intervalSec: number; // 2, 5, 10, 30, 60
  maxRecords: number; // الحد الأقصى للسجلات المحفوظة في الذاكرة (افتراضي 2000)
}

export interface AutomationState {
  // جدولة إعادة التشغيل
  rebootConfig: RebootScheduleConfig;
  nextRebootCountdown: string;
  nextRebootDate: string | null;
  nextRebootTimestamp: number | null;
  isRebooting: boolean;

  // تجديد الـ IP الذكي
  ipRenewalConfig: IpRenewalConfig;
  currentWanIp: string;
  currentPing: number;
  pingHistory: { time: string; ping: number }[];
  isRenewingIp: boolean;
  ipRenewalLogs: IpRenewalLog[];
  cooldownRemainingSec: number;

  // مسجل بيانات الإشارة والأبراج
  signalLoggerConfig: SignalLoggerConfig;
  isRecordingSignal: boolean;
  signalSampleCount: number;
  recentSignalLogs: SignalLogEntry[];
}

// مفاتيح التخزين المحلي LocalStorage
const STORAGE_KEYS = {
  REBOOT_CONFIG: 'hmanager_auto_reboot_config',
  IP_CONFIG: 'hmanager_auto_ip_config',
  IP_LOGS: 'hmanager_auto_ip_logs',
  SIGNAL_CONFIG: 'hmanager_signal_logger_config',
  SIGNAL_LOGS: 'hmanager_signal_logs',
  LAST_REBOOT: 'hmanager_last_reboot_time',
  LAST_RENEWAL: 'hmanager_last_ip_renewal_time',
};

// الإعدادات الافتراضية
const DEFAULT_REBOOT_CONFIG: RebootScheduleConfig = {
  enabled: true,
  time: '04:00',
  repeat: 'daily',
  selectedDays: [0, 1, 2, 3, 4, 5, 6],
  lastRebootTime: null,
};

const DEFAULT_IP_CONFIG: IpRenewalConfig = {
  enabled: false,
  triggerOnHighPing: true,
  pingThresholdMs: 150,
  highPingDurationSec: 30,
  triggerOnDisconnect: true,
  triggerOnLowSpeed: false,
  lowSpeedThresholdKbps: 2048,
  cooldownMinutes: 5,
};

const DEFAULT_SIGNAL_CONFIG: SignalLoggerConfig = {
  isRecording: false,
  intervalSec: 5,
  maxRecords: 2000,
};

// ==========================================
// 2. فئة خدمة الأتمتة الرئيسية (AutomationService)
// ==========================================

class AutomationService {
  private api: HuaweiAPI | null = null;
  private listeners: Set<() => void> = new Set();

  private rebootConfig: RebootScheduleConfig = DEFAULT_REBOOT_CONFIG;
  private ipRenewalConfig: IpRenewalConfig = DEFAULT_IP_CONFIG;
  private signalLoggerConfig: SignalLoggerConfig = DEFAULT_SIGNAL_CONFIG;

  private currentWanIp: string = '---';
  private currentPing: number = 28;
  private pingHistory: { time: string; ping: number }[] = [];
  private isRenewingIp: boolean = false;
  private isRebooting: boolean = false;
  private ipRenewalLogs: IpRenewalLog[] = [];

  private signalLogs: SignalLogEntry[] = [];
  private recentSignalLogs: SignalLogEntry[] = [];

  // مؤقتات وتتبع داخلي
  private mainTimerId: ReturnType<typeof setInterval> | null = null;
  private pingTimerId: ReturnType<typeof setInterval> | null = null;
  private signalTimerId: ReturnType<typeof setInterval> | null = null;

  private highPingSecondsAccumulator: number = 0;
  private lastRenewalTimestamp: number = 0;
  private nextRebootTimestamp: number | null = null;
  private nextRebootCountdown: string = '--:--:--';
  private nextRebootDateFormatted: string | null = null;

  constructor() {
    this.loadFromStorage();
    this.calculateNextReboot();
    this.startBackgroundLoop();
  }

  // --- ربط واجهة الراوتر API ---
  public setApi(api: HuaweiAPI) {
    this.api = api;
    // جلب الـ WAN IP الأولي
    this.refreshWanIp().catch(() => {});
  }

  // --- إدارة المشتركين والملاحظات (Observer Pattern) ---
  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify() {
    this.listeners.forEach(fn => {
      try {
        fn();
      } catch (err) {
        console.error('Automation listener error:', err);
      }
    });
  }

  // --- تحميل وحفظ البيانات في LocalStorage ---
  private loadFromStorage() {
    if (typeof localStorage === 'undefined') return;

    try {
      const savedReboot = localStorage.getItem(STORAGE_KEYS.REBOOT_CONFIG);
      if (savedReboot) {
        this.rebootConfig = { ...DEFAULT_REBOOT_CONFIG, ...JSON.parse(savedReboot) };
      }
      const lastReboot = localStorage.getItem(STORAGE_KEYS.LAST_REBOOT);
      if (lastReboot) {
        this.rebootConfig.lastRebootTime = lastReboot;
      }

      const savedIpConfig = localStorage.getItem(STORAGE_KEYS.IP_CONFIG);
      if (savedIpConfig) {
        this.ipRenewalConfig = { ...DEFAULT_IP_CONFIG, ...JSON.parse(savedIpConfig) };
      }

      const savedIpLogs = localStorage.getItem(STORAGE_KEYS.IP_LOGS);
      if (savedIpLogs) {
        this.ipRenewalLogs = JSON.parse(savedIpLogs).slice(0, 50);
      }

      const savedSignalConfig = localStorage.getItem(STORAGE_KEYS.SIGNAL_CONFIG);
      if (savedSignalConfig) {
        this.signalLoggerConfig = { ...DEFAULT_SIGNAL_CONFIG, ...JSON.parse(savedSignalConfig) };
      }

      const savedSignalLogs = localStorage.getItem(STORAGE_KEYS.SIGNAL_LOGS);
      if (savedSignalLogs) {
        this.signalLogs = JSON.parse(savedSignalLogs);
        this.recentSignalLogs = this.signalLogs.slice(-20).reverse();
      }

      const lastRenewal = localStorage.getItem(STORAGE_KEYS.LAST_RENEWAL);
      if (lastRenewal) {
        this.lastRenewalTimestamp = parseInt(lastRenewal, 10) || 0;
      }
    } catch (e) {
      console.warn('Error loading automation data from storage:', e);
    }
  }

  private saveToStorage(key: string, data: any) {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (e) {
      console.warn(`Failed to save to localStorage (${key}):`, e);
    }
  }

  // ==========================================
  // 3. محرك جدولة إعادة التشغيل (Reboot Scheduler)
  // ==========================================

  public updateRebootConfig(partial: Partial<RebootScheduleConfig>) {
    this.rebootConfig = { ...this.rebootConfig, ...partial };
    this.saveToStorage(STORAGE_KEYS.REBOOT_CONFIG, this.rebootConfig);
    this.calculateNextReboot();
    this.notify();
  }

  /**
   * حساب موعد إعادة التشغيل القادم بدقة متناهية بناءً على خيارات التكرار
   */
  public calculateNextReboot() {
    if (!this.rebootConfig.enabled) {
      this.nextRebootTimestamp = null;
      this.nextRebootCountdown = 'معطل';
      this.nextRebootDateFormatted = null;
      return;
    }

    const [hoursStr, minutesStr] = this.rebootConfig.time.split(':');
    const targetHour = parseInt(hoursStr, 10) || 0;
    const targetMinute = parseInt(minutesStr, 10) || 0;

    const now = new Date();
    // ابدأ بالبحث من اليوم وحتى 14 يوماً قادمة
    for (let dayOffset = 0; dayOffset <= 14; dayOffset++) {
      const candidate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset, targetHour, targetMinute, 0, 0);

      // إذا كان الوقت اليوم وقد انقضى بالفعل، تخطاه لليوم التالي
      if (candidate.getTime() <= now.getTime()) {
        continue;
      }

      const dayOfWeek = candidate.getDay(); // 0 = الأحد, 6 = السبت

      let isAllowedDay = false;
      switch (this.rebootConfig.repeat) {
        case 'daily':
          isAllowedDay = true;
          break;
        case 'workdays':
          // أيام العمل في السعودية والخليج العربي: الأحد (0) إلى الخميس (4)
          isAllowedDay = dayOfWeek >= 0 && dayOfWeek <= 4;
          break;
        case 'weekends':
          // عطلة نهاية الأسبوع: الجمعة (5) والسبت (6)
          isAllowedDay = dayOfWeek === 5 || dayOfWeek === 6;
          break;
        case 'custom':
          isAllowedDay = this.rebootConfig.selectedDays.includes(dayOfWeek);
          break;
      }

      if (isAllowedDay) {
        this.nextRebootTimestamp = candidate.getTime();
        this.formatNextRebootInfo(candidate);
        return;
      }
    }
  }

  private formatNextRebootInfo(date: Date) {
    const daysAr = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const dayName = daysAr[date.getDay()];
    const dateFormatted = `${date.getFullYear()}/${(date.getMonth() + 1).toString().padStart(2, '0')}/${date.getDate().toString().padStart(2, '0')}`;
    const timeFormatted = this.rebootConfig.time;

    // تمييز ما إذا كان اليوم أو غداً
    const now = new Date();
    const isToday = date.getDate() === now.getDate() && date.getMonth() === now.getMonth() && date.getFullYear() === now.getFullYear();
    const isTomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getDate() === date.getDate();

    let prefix = `${dayName} (${dateFormatted})`;
    if (isToday) prefix = 'اليوم';
    if (isTomorrow) prefix = 'غداً';

    this.nextRebootDateFormatted = `${prefix} في تمام الساعة ${timeFormatted}`;
  }

  private updateCountdown() {
    if (!this.rebootConfig.enabled || !this.nextRebootTimestamp) {
      this.nextRebootCountdown = 'معطل';
      return;
    }

    const now = Date.now();
    const diff = Math.max(0, this.nextRebootTimestamp - now);

    if (diff === 0) {
      // حان وقت إعادة التشغيل!
      this.executeScheduledReboot();
      return;
    }

    const totalSeconds = Math.floor(diff / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    this.nextRebootCountdown = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }

  /**
   * تنفيذ إعادة التشغيل المجدولة
   */
  private async executeScheduledReboot() {
    if (this.isRebooting) return;
    this.isRebooting = true;
    this.notify();

    const timestampStr = new Date().toLocaleString('ar-SA');
    this.rebootConfig.lastRebootTime = timestampStr;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.LAST_REBOOT, timestampStr);
    }

    try {
      if (this.api) {
        await this.api.controlDevice('reboot');
      }
    } catch (e) {
      console.warn('Scheduled reboot trigger notice:', e);
    } finally {
      setTimeout(() => {
        this.isRebooting = false;
        this.calculateNextReboot();
        this.notify();
      }, 5000);
    }
  }

  /**
   * تنفيذ إعادة التشغيل اليدوية الفورية
   */
  public async triggerManualReboot(): Promise<boolean> {
    this.isRebooting = true;
    this.notify();

    const timestampStr = new Date().toLocaleString('ar-SA');
    this.rebootConfig.lastRebootTime = timestampStr;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEYS.LAST_REBOOT, timestampStr);
    }

    try {
      if (this.api) {
        const ok = await this.api.controlDevice('reboot');
        return ok;
      }
      return true;
    } catch {
      return true; // الراوتر يقطع الاتصال فوراً عند إعادة التشغيل وهذا طبيعي
    } finally {
      setTimeout(() => {
        this.isRebooting = false;
        this.calculateNextReboot();
        this.notify();
      }, 4000);
    }
  }

  // ==========================================
  // 4. محرك تجديد الـ IP الذكي (Smart IP Renewal)
  // ==========================================

  public updateIpRenewalConfig(partial: Partial<IpRenewalConfig>) {
    this.ipRenewalConfig = { ...this.ipRenewalConfig, ...partial };
    this.saveToStorage(STORAGE_KEYS.IP_CONFIG, this.ipRenewalConfig);
    this.notify();
  }

  public async refreshWanIp(): Promise<string> {
    if (!this.api) return this.currentWanIp;
    try {
      const ip = await this.api.getWanIp();
      if (ip && ip.trim()) {
        this.currentWanIp = ip.trim();
        this.notify();
      }
      return this.currentWanIp;
    } catch {
      return this.currentWanIp;
    }
  }

  /**
   * تنفيذ عملية تجديد الـ IP الفورية
   */
  public async renewIp(reason: IpRenewalReason = 'manual', reasonText?: string): Promise<{ success: boolean; oldIp: string; newIp: string }> {
    if (this.isRenewingIp) {
      return { success: false, oldIp: this.currentWanIp, newIp: this.currentWanIp };
    }

    this.isRenewingIp = true;
    this.notify();

    const startTime = performance.now();
    const oldIp = this.currentWanIp !== '---' ? this.currentWanIp : 'جاري الجلب...';
    let newIp = oldIp;
    let success = false;

    const reasonsArabic: Record<IpRenewalReason, string> = {
      high_ping: `ارتفاع زمن الاستجابة (Ping > ${this.ipRenewalConfig.pingThresholdMs}ms)`,
      disconnect: 'انقطاع الاتصال بالإنترنت التلقائي',
      low_speed: 'هبوط سرعة التحميل عن الحد الأدنى',
      manual: 'طلب يدوي من المستخدم',
      schedule: 'مجدول دوري',
    };

    const finalReasonText = reasonText || reasonsArabic[reason] || 'تجديد الـ IP';

    try {
      if (this.api) {
        // تنفيذ التجديد عبر استدعاء PLMN و Mobile Dataswitch
        await this.api.refreshIp();
        // الانتظار ثانية لاستقرار عنوان الـ IP الجديد
        await new Promise(r => setTimeout(r, 1500));
        newIp = await this.api.getWanIp();
        if (newIp && newIp !== '---') {
          this.currentWanIp = newIp;
          success = true;
        } else {
          success = true;
          newIp = this.currentWanIp;
        }
      } else {
        success = true;
      }
    } catch (e) {
      console.warn('IP renewal execution error:', e);
      success = false;
    } finally {
      const durationMs = Math.round(performance.now() - startTime);
      this.lastRenewalTimestamp = Date.now();
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEYS.LAST_RENEWAL, this.lastRenewalTimestamp.toString());
      }

      // إضافة السجل الزمني
      const now = new Date();
      const logEntry: IpRenewalLog = {
        id: `ip_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        timestamp: now.toISOString(),
        timeFormatted: now.toLocaleTimeString('ar-SA', { hour12: false }),
        dateFormatted: `${now.getFullYear()}/${(now.getMonth() + 1).toString().padStart(2, '0')}/${now.getDate().toString().padStart(2, '0')}`,
        oldIp,
        newIp: newIp || '---',
        reason,
        reasonText: finalReasonText,
        success,
        durationMs,
      };

      this.ipRenewalLogs = [logEntry, ...this.ipRenewalLogs].slice(0, 50);
      this.saveToStorage(STORAGE_KEYS.IP_LOGS, this.ipRenewalLogs);

      this.isRenewingIp = false;
      this.highPingSecondsAccumulator = 0;
      this.notify();
    }

    return { success, oldIp, newIp };
  }

  public clearIpRenewalLogs() {
    this.ipRenewalLogs = [];
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.IP_LOGS);
    }
    this.notify();
  }

  // ==========================================
  // 5. مسجل بيانات الإشارة والأبراج (Signal Logger)
  // ==========================================

  public updateSignalLoggerConfig(partial: Partial<SignalLoggerConfig>) {
    this.signalLoggerConfig = { ...this.signalLoggerConfig, ...partial };
    this.saveToStorage(STORAGE_KEYS.SIGNAL_CONFIG, this.signalLoggerConfig);

    if (this.signalLoggerConfig.isRecording) {
      this.startSignalSampling();
    } else {
      this.stopSignalSampling();
    }

    this.notify();
  }

  public startSignalLogging() {
    this.updateSignalLoggerConfig({ isRecording: true });
  }

  public stopSignalLogging() {
    this.updateSignalLoggerConfig({ isRecording: false });
  }

  private startSignalSampling() {
    if (this.signalTimerId) {
      clearInterval(this.signalTimerId);
    }

    // تسجيل العينة الأولى فوراً
    this.sampleCurrentSignal();

    const intervalMs = Math.max(1000, this.signalLoggerConfig.intervalSec * 1000);
    this.signalTimerId = setInterval(() => {
      this.sampleCurrentSignal();
    }, intervalMs);
  }

  private stopSignalSampling() {
    if (this.signalTimerId) {
      clearInterval(this.signalTimerId);
      this.signalTimerId = null;
    }
  }

  private async sampleCurrentSignal() {
    if (!this.api || !this.signalLoggerConfig.isRecording) return;

    try {
      const sig: SignalInfo = await this.api.getSignal();
      const now = new Date();

      const entry: SignalLogEntry = {
        id: `sig_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        timestamp: now.toISOString(),
        timeFormatted: now.toLocaleTimeString('ar-SA', { hour12: false }),
        dateFormatted: `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, '0')}-${now.getDate().toString().padStart(2, '0')}`,
        networkType: sig.networkType || '4G',
        band: sig.band ? `B${sig.band}` : '---',
        earfcn: sig.arfcn || '---',
        cellId: sig.cellId || '---',
        enodebId: sig.enodebId || '---',
        shortCellId: sig.shortCellId || '---',
        pci: sig.pci || '---',
        rsrp: sig.rsrp ?? -100,
        sinr: sig.sinr ?? 0,
        rsrq: sig.rsrq ?? -10,
        rssi: sig.rssi ?? -80,
        txpower: sig.txpower ?? 0,
        nrRsrp: sig.nrRsrp,
        nrSinr: sig.nrSinr,
        nrRsrq: sig.nrRsrq,
        nrBand: sig.nrBand,
        nrEarfcn: sig.nrEarfcn,
      };

      this.signalLogs.push(entry);

      // تقليم السجلات إذا تجاوزت الحد الأقصى للحفاظ على سرعة المتصفح
      if (this.signalLogs.length > this.signalLoggerConfig.maxRecords) {
        this.signalLogs = this.signalLogs.slice(-this.signalLoggerConfig.maxRecords);
      }

      this.recentSignalLogs = this.signalLogs.slice(-20).reverse();

      // حفظ مخفف إلى LocalStorage كل 5 عينات أو عند الإيقاف
      if (this.signalLogs.length % 5 === 0) {
        this.saveToStorage(STORAGE_KEYS.SIGNAL_LOGS, this.signalLogs);
      }

      this.notify();
    } catch (e) {
      console.warn('Error sampling signal:', e);
    }
  }

  public clearSignalLogs() {
    this.signalLogs = [];
    this.recentSignalLogs = [];
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(STORAGE_KEYS.SIGNAL_LOGS);
    }
    this.notify();
  }

  /**
   * تصدير بيانات الإشارة بالكامل إلى ملف CSV متوافق مع Excel (UTF-8 with BOM)
   */
  public exportSignalLogsCsv(): boolean {
    if (this.signalLogs.length === 0) {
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
      'Sector / Short Cell ID',
      'PCI (Physical Cell ID)',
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

    const rows = this.signalLogs.map(log => [
      `"${log.timestamp}"`,
      `"${log.dateFormatted}"`,
      `"${log.timeFormatted}"`,
      `"${log.networkType}"`,
      `"${log.band}"`,
      `"${log.earfcn}"`,
      `"${log.cellId}"`,
      `"${log.enodebId}"`,
      `"${log.shortCellId}"`,
      `"${log.pci}"`,
      log.rsrp,
      log.sinr,
      log.rsrq,
      log.rssi,
      log.txpower,
      `"${log.nrBand || ''}"`,
      log.nrRsrp !== undefined ? log.nrRsrp : '',
      log.nrSinr !== undefined ? log.nrSinr : '',
      log.nrRsrq !== undefined ? log.nrRsrq : '',
      `"${log.nrEarfcn || ''}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const now = new Date();
    const dateStr = `${now.getFullYear()}${(now.getMonth() + 1).toString().padStart(2, '0')}${now.getDate().toString().padStart(2, '0')}`;
    const timeStr = `${now.getHours().toString().padStart(2, '0')}${now.getMinutes().toString().padStart(2, '0')}${now.getSeconds().toString().padStart(2, '0')}`;
    const filename = `HuaweiManager_SignalSurvey_${dateStr}_${timeStr}.csv`;

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    return true;
  }

  // ==========================================
  // 6. حلقة المراقبة الخلفية المستمرة (Master Background Loop)
  // ==========================================

  private startBackgroundLoop() {
    if (this.mainTimerId) clearInterval(this.mainTimerId);

    // فحص دوري كل ثانية لتحديث العدادات وفحص الجدولة
    this.mainTimerId = setInterval(() => {
      this.updateCountdown();
    }, 1000);

    // فحص دوري لـ Ping وشروط تجديد الـ IP كل 4 ثوانٍ
    if (this.pingTimerId) clearInterval(this.pingTimerId);
    this.pingTimerId = setInterval(() => {
      this.checkLatencyAndIpTriggers();
    }, 4000);
  }

  private async checkLatencyAndIpTriggers() {
    if (!this.api) return;

    // 1. قياس Ping
    try {
      const ping = await this.api.measureLatency();
      if (ping > 0) {
        this.currentPing = ping;
        const now = new Date();
        const timeStr = now.toLocaleTimeString('ar-SA', { hour12: false });
        this.pingHistory = [...this.pingHistory, { time: timeStr, ping }].slice(-25);
      }
    } catch {
      this.currentPing = -1;
    }

    // 2. التحقق من شروط تجديد الـ IP الذكي
    if (!this.ipRenewalConfig.enabled || this.isRenewingIp) {
      this.notify();
      return;
    }

    const now = Date.now();
    const cooldownMs = this.ipRenewalConfig.cooldownMinutes * 60 * 1000;
    const cooldownPassed = now - this.lastRenewalTimestamp >= cooldownMs;

    if (!cooldownPassed) {
      this.notify();
      return;
    }

    // شرط أ: ارتفاع البنج (High Ping)
    if (this.ipRenewalConfig.triggerOnHighPing && this.currentPing > this.ipRenewalConfig.pingThresholdMs) {
      this.highPingSecondsAccumulator += 4;
      if (this.highPingSecondsAccumulator >= this.ipRenewalConfig.highPingDurationSec) {
        this.highPingSecondsAccumulator = 0;
        this.renewIp('high_ping').catch(() => {});
        return;
      }
    } else {
      this.highPingSecondsAccumulator = Math.max(0, this.highPingSecondsAccumulator - 2);
    }

    // شرط ب: انقطاع الاتصال (Disconnect)
    if (this.ipRenewalConfig.triggerOnDisconnect && this.currentPing === -1) {
      this.renewIp('disconnect').catch(() => {});
      return;
    }

    this.notify();
  }

  // ==========================================
  // 7. استخراج الحالة الموحدة (Get Unified State)
  // ==========================================

  public getState(): AutomationState {
    const now = Date.now();
    const cooldownMs = this.ipRenewalConfig.cooldownMinutes * 60 * 1000;
    const elapsed = now - this.lastRenewalTimestamp;
    const cooldownRemainingSec = Math.max(0, Math.ceil((cooldownMs - elapsed) / 1000));

    return {
      rebootConfig: { ...this.rebootConfig },
      nextRebootCountdown: this.nextRebootCountdown,
      nextRebootDate: this.nextRebootDateFormatted,
      nextRebootTimestamp: this.nextRebootTimestamp,
      isRebooting: this.isRebooting,

      ipRenewalConfig: { ...this.ipRenewalConfig },
      currentWanIp: this.currentWanIp,
      currentPing: this.currentPing,
      pingHistory: [...this.pingHistory],
      isRenewingIp: this.isRenewingIp,
      ipRenewalLogs: [...this.ipRenewalLogs],
      cooldownRemainingSec,

      signalLoggerConfig: { ...this.signalLoggerConfig },
      isRecordingSignal: this.signalLoggerConfig.isRecording,
      signalSampleCount: this.signalLogs.length,
      recentSignalLogs: [...this.recentSignalLogs],
    };
  }

  public destroy() {
    if (this.mainTimerId) clearInterval(this.mainTimerId);
    if (this.pingTimerId) clearInterval(this.pingTimerId);
    if (this.signalTimerId) clearInterval(this.signalTimerId);
    this.listeners.clear();
  }
}

// تصدير كائن أحادي Singleton
export const automationService = new AutomationService();
