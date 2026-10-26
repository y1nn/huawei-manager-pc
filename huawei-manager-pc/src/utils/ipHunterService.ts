/**
 * IP Subnet Hunter & Cell Tower Keeper Service
 * تثبيت نطاق الـ IP والبرج المفضل لراوترات هواوي
 * 
 * Professional, reliable background service for:
 * 1. IP Subnet Hunting: Automatically cycling WAN IP until matching preferred prefix (e.g. 10.87.*)
 * 2. IP Subnet Keeper: Background watchdog that re-hunts preferred IP range if network drops or changes
 * 3. Cell Tower Keeper: Bookmarking current eNodeB/Cell/PCI and guarding against unwanted tower handovers
 */

import type { HuaweiAPI } from '../api/huaweiApi';
import type { SignalInfo } from '../api/types';
import { decodeTowerCell } from './bandInfo';

export type HunterStatus = 'idle' | 'hunting' | 'matched' | 'failed' | 'cancelled';

export interface HuntAttempt {
  attempt: number;
  ip: string;
  matched: boolean;
  timestamp: number;
  timeFormatted: string;
}

export interface PreferredTower {
  enodebId: string;
  cellId: string;
  pci: string;
  band: string;
  dlFreqMhz?: string;
  recordedAt: string;
}

export interface TowerHandoverEvent {
  timestamp: number;
  timeFormatted: string;
  fromCellId: string;
  fromEnodebId: string;
  fromPci: string;
  toCellId: string;
  toEnodebId: string;
  toPci: string;
}

export interface IpHunterConfig {
  preferredSubnet: string; // e.g. "10.87." or "10.87.26."
  autoGuardEnabled: boolean; // Watchdog to re-hunt if IP deviates
  maxAttempts: number; // 0 = unlimited, or 10, 20
  delayBetweenAttemptsMs: number; // default 2200ms
  towerGuardEnabled: boolean;
  preferredTower: PreferredTower | null;
  towerAutoRevert: boolean; // Auto refresh connection if tower deviates
}

export interface IpHunterState {
  status: HunterStatus;
  currentAttempt: number;
  maxAttempts: number;
  targetSubnet: string;
  currentWanIp: string;
  history: HuntAttempt[];
  lastMatchedIp: string | null;
  isTowerDeviated: boolean;
  currentTower: { enodebId: string; cellId: string; pci: string; band: string } | null;
  preferredTower: PreferredTower | null;
}

type Listener = (state: IpHunterState) => void;

const STORAGE_KEYS = {
  CONFIG: 'hmanager_ip_hunter_config',
  HISTORY: 'hmanager_ip_hunter_history',
};

class IpHunterService {
  private config: IpHunterConfig = {
    preferredSubnet: '10.87.',
    autoGuardEnabled: false,
    maxAttempts: 15,
    delayBetweenAttemptsMs: 2500,
    towerGuardEnabled: false,
    preferredTower: null,
    towerAutoRevert: false,
  };

  private status: HunterStatus = 'idle';
  private currentAttempt = 0;
  private currentWanIp = '---';
  private history: HuntAttempt[] = [];
  private lastMatchedIp: string | null = null;
  private abortController: AbortController | null = null;
  private listeners: Set<Listener> = new Set();
  private isTowerDeviated = false;
  private currentTower: { enodebId: string; cellId: string; pci: string; band: string } | null = null;
  private lastGuardCheck = 0;
  private handoverHistory: TowerHandoverEvent[] = [];

  constructor() {
    this.loadFromStorage();
  }

  // ----------------------------------------------------
  // Subscriptions & State
  // ----------------------------------------------------
  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  private notify() {
    const s = this.getState();
    this.listeners.forEach(fn => {
      try {
        fn(s);
      } catch (err) {
        console.error('IpHunter listener error:', err);
      }
    });
  }

  public getState(): IpHunterState {
    return {
      status: this.status,
      currentAttempt: this.currentAttempt,
      maxAttempts: this.config.maxAttempts,
      targetSubnet: this.config.preferredSubnet,
      currentWanIp: this.currentWanIp,
      history: [...this.history],
      lastMatchedIp: this.lastMatchedIp,
      isTowerDeviated: this.isTowerDeviated,
      currentTower: this.currentTower,
      preferredTower: this.config.preferredTower,
    };
  }

  public getConfig(): IpHunterConfig {
    return { ...this.config };
  }

  public updateConfig(partial: Partial<IpHunterConfig>) {
    this.config = { ...this.config, ...partial };
    this.saveToStorage();
    this.notify();
  }

  // ----------------------------------------------------
  // IP Hunting Workflow
  // ----------------------------------------------------
  public async startHunting(
    api: HuaweiAPI,
    targetSubnet?: string,
    maxAttempts?: number
  ): Promise<boolean> {
    if (this.status === 'hunting') {
      return false;
    }

    if (targetSubnet) {
      this.config.preferredSubnet = targetSubnet.trim();
    }
    if (typeof maxAttempts === 'number') {
      this.config.maxAttempts = maxAttempts;
    }
    this.saveToStorage();

    const normalizedTarget = this.config.preferredSubnet.trim();
    if (!normalizedTarget) {
      return false;
    }

    this.abortController = new AbortController();
    this.status = 'hunting';
    this.currentAttempt = 0;
    this.history = [];
    this.notify();

    // Check if current IP already matches
    try {
      const initialIp = await api.getWanIp().catch(() => '');
      if (initialIp && initialIp !== '---') {
        this.currentWanIp = initialIp;
        if (this.isSubnetMatch(initialIp, normalizedTarget)) {
          this.status = 'matched';
          this.lastMatchedIp = initialIp;
          this.recordAttempt(1, initialIp, true);
          this.saveToStorage();
          this.notify();
          return true;
        }
      }
    } catch {
      // Continue to active hunting
    }

    // Active hunt loop
    const max = this.config.maxAttempts;
    while (!this.abortController.signal.aborted) {
      this.currentAttempt++;
      this.notify();

      try {
        // Trigger network re-registration
        await api.refreshIp();

        // Wait for modem connection to settle
        const waitMs = api.isDemo() ? 600 : this.config.delayBetweenAttemptsMs;
        await this.delay(waitMs, this.abortController.signal);

        // Fetch refreshed WAN IP
        let fetchedIp = await api.getWanIp().catch(() => '');
        if (!fetchedIp || fetchedIp === '---') {
          // Fallback to deviceInfo
          const dev = await api.getDeviceInfo().catch(() => null);
          fetchedIp = dev?.wanIpAddress || '';
        }

        if (fetchedIp && fetchedIp !== '---') {
          this.currentWanIp = fetchedIp;
          const matched = this.isSubnetMatch(fetchedIp, normalizedTarget);
          this.recordAttempt(this.currentAttempt, fetchedIp, matched);

          if (matched) {
            this.status = 'matched';
            this.lastMatchedIp = fetchedIp;
            this.saveToStorage();
            this.notify();
            return true;
          }
        } else {
          this.recordAttempt(this.currentAttempt, 'فشل جلب الـ IP', false);
        }
      } catch (err: any) {
        if (this.abortController.signal.aborted) break;
        this.recordAttempt(this.currentAttempt, 'خطأ أثناء المحاولة', false);
      }

      // Check max attempts
      if (max > 0 && this.currentAttempt >= max) {
        this.status = 'failed';
        this.notify();
        return false;
      }

      // Short cooling breath before next attempt
      await this.delay(800, this.abortController.signal).catch(() => {});
    }

    if (this.status === 'hunting') {
      this.status = 'cancelled';
      this.notify();
    }
    return false;
  }

  public cancelHunting() {
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    this.status = 'cancelled';
    this.notify();
  }

  public resetStatus() {
    this.status = 'idle';
    this.notify();
  }

  // ----------------------------------------------------
  // IP Subnet Watchdog / Guard
  // ----------------------------------------------------
  public checkIpWatchdog(currentIp: string, api: HuaweiAPI) {
    if (!this.config.autoGuardEnabled || this.status === 'hunting') {
      return;
    }

    if (!currentIp || currentIp === '---' || !this.config.preferredSubnet) {
      return;
    }

    this.currentWanIp = currentIp;

    // Throttle check to once every 10 seconds
    const now = Date.now();
    if (now - this.lastGuardCheck < 10000) return;
    this.lastGuardCheck = now;

    const matches = this.isSubnetMatch(currentIp, this.config.preferredSubnet);
    if (!matches) {
      // Current IP deviated from preferred subnet!
      console.log(`[IpHunter] IP ${currentIp} deviated from target ${this.config.preferredSubnet}. Triggering auto-hunt.`);
      this.startHunting(api, this.config.preferredSubnet, this.config.maxAttempts || 15);
    }
  }

  // ----------------------------------------------------
  // Cell Tower Keeper Workflow
  // ----------------------------------------------------
  public savePreferredTowerFromSignal(signal: SignalInfo) {
    const tower = decodeTowerCell(signal.cellId, signal.pci, signal.tac, signal.plmn);
    const pref: PreferredTower = {
      enodebId: tower.enodebId ? String(tower.enodebId) : '',
      cellId: String(signal.cellId || ''),
      pci: String(signal.pci || ''),
      band: String(signal.band || ''),
      dlFreqMhz: signal.dlFreqMhz || signal.arfcn || '',
      recordedAt: new Date().toLocaleTimeString('ar-SA', { hour12: false }),
    };

    this.config.preferredTower = pref;
    this.config.towerGuardEnabled = true;
    this.isTowerDeviated = false;
    this.saveToStorage();
    this.notify();
  }

  public clearPreferredTower() {
    this.config.preferredTower = null;
    this.config.towerGuardEnabled = false;
    this.isTowerDeviated = false;
    this.saveToStorage();
    this.notify();
  }

  public checkTowerWatchdog(signal: SignalInfo, api: HuaweiAPI): { isDeviated: boolean; details?: string } {
    if (!signal) return { isDeviated: false };

    const tower = decodeTowerCell(signal.cellId, signal.pci, signal.tac, signal.plmn);
    const curr = {
      enodebId: tower.enodebId ? String(tower.enodebId) : '',
      cellId: String(signal.cellId || ''),
      pci: String(signal.pci || ''),
      band: String(signal.band || ''),
    };
    this.currentTower = curr;

    if (!this.config.towerGuardEnabled || !this.config.preferredTower) {
      this.isTowerDeviated = false;
      this.notify();
      return { isDeviated: false };
    }

    const pref = this.config.preferredTower;
    const cellMismatch = pref.cellId && curr.cellId && pref.cellId !== curr.cellId;
    const pciMismatch = pref.pci && curr.pci && pref.pci !== curr.pci;
    const enodebMismatch = pref.enodebId && curr.enodebId && pref.enodebId !== curr.enodebId;

    const deviated = Boolean(cellMismatch || pciMismatch || enodebMismatch);
    const prevDeviated = this.isTowerDeviated;
    this.isTowerDeviated = deviated;

    if (deviated && !prevDeviated) {
      // Record handover event
      this.recordHandoverEvent(pref, curr);

      // Auto-revert if configured
      if (this.config.towerAutoRevert && !api.isDemo()) {
        console.log('[TowerKeeper] Tower deviated, attempting automatic re-register to recover preferred tower');
        api.refreshIp().catch(() => {});
      }
    }

    this.notify();
    return {
      isDeviated: deviated,
      details: deviated
        ? `البرج الحالي (eNodeB: ${curr.enodebId || '-'}, PCI: ${curr.pci}) يختلف عن البرج المعتمد (eNodeB: ${pref.enodebId || '-'}, PCI: ${pref.pci})`
        : undefined,
    };
  }

  public getHandoverHistory(): TowerHandoverEvent[] {
    return [...this.handoverHistory];
  }

  // ----------------------------------------------------
  // Helpers & Storage
  // ----------------------------------------------------
  private isSubnetMatch(ip: string, targetPrefix: string): boolean {
    if (!ip || !targetPrefix) return false;
    const cleanIp = ip.trim();
    const cleanTarget = targetPrefix.trim().replace(/\*+$/, ''); // remove trailing asterisks
    return cleanIp.startsWith(cleanTarget);
  }

  private recordAttempt(attempt: number, ip: string, matched: boolean) {
    const entry: HuntAttempt = {
      attempt,
      ip,
      matched,
      timestamp: Date.now(),
      timeFormatted: new Date().toLocaleTimeString('ar-SA', { hour12: false }),
    };
    this.history.unshift(entry);
    if (this.history.length > 30) {
      this.history.pop();
    }
  }

  private recordHandoverEvent(
    pref: PreferredTower,
    curr: { enodebId: string; cellId: string; pci: string }
  ) {
    const now = new Date();
    this.handoverHistory.unshift({
      timestamp: Date.now(),
      timeFormatted: now.toLocaleTimeString('ar-SA', { hour12: false }),
      fromCellId: pref.cellId,
      fromEnodebId: pref.enodebId,
      fromPci: pref.pci,
      toCellId: curr.cellId,
      toEnodebId: curr.enodebId,
      toPci: curr.pci,
    });
    if (this.handoverHistory.length > 20) {
      this.handoverHistory.pop();
    }
  }

  private delay(ms: number, signal?: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(), ms);
      if (signal) {
        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            reject(new Error('Aborted'));
          },
          { once: true }
        );
      }
    });
  }

  private loadFromStorage() {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.CONFIG);
      if (raw) {
        const parsed = JSON.parse(raw);
        this.config = { ...this.config, ...parsed };
      }
    } catch {
      // Ignore
    }
  }

  private saveToStorage() {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEYS.CONFIG, JSON.stringify(this.config));
    } catch {
      // Ignore
    }
  }
}

// Singleton Instance
export const ipHunterService = new IpHunterService();
