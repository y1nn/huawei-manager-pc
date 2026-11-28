import { useSyncExternalStore } from 'react';
import type {
  AntennaInfo,
  AppMode,
  ConnectedDevice,
  ConnectionPhase,
  ConnectionStatus,
  DeviceInfo,
  LoginResult,
  MonthlyTraffic,
  NetModeInfo,
  PlmnInfo,
  RouterCapabilities,
  SignalHistoryPoint,
  SignalInfo,
  ToastItem,
  ToastLevel,
  TrafficStats,
} from '../../api/types';
import { DemoRouterClient } from '../api/DemoRouterClient';
import { HiLinkRouterClient } from '../api/HiLinkRouterClient';
import type { IRouterClient } from '../api/RouterClient';
import { isRouterError } from '../transport/RouterTransport';

const STORAGE_HOST_KEY = 'hmanager_host';
const STORAGE_MODE_KEY = 'hmanager_mode';
const MAX_SIGNAL_HISTORY = 60;

type Listener = () => void;

function readInitialHost(): string {
  if (typeof localStorage === 'undefined') return '192.168.8.1';
  try {
    const saved = localStorage.getItem(STORAGE_HOST_KEY)?.trim();
    return saved || '192.168.8.1';
  } catch {
    return '192.168.8.1';
  }
}

function readInitialMode(): AppMode {
  if (typeof localStorage === 'undefined') return 'live';
  try {
    const saved = localStorage.getItem(STORAGE_MODE_KEY);
    return saved === 'demo' ? 'demo' : 'live';
  } catch {
    return 'live';
  }
}

function persistStorage(key: string, value: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

// ============================================================================
// Active Router Client Instances (Strictly Isolated Live vs Demo)
// ============================================================================

const initialHost = readInitialHost();
const initialMode = readInitialMode();

const liveClient = new HiLinkRouterClient(initialHost);
const demoClient = new DemoRouterClient(initialHost);
let activeClient: IRouterClient = initialMode === 'demo' ? demoClient : liveClient;

let sessionAbortController = new AbortController();
let connectEpoch = 0;

function resetSessionAbort(): AbortSignal {
  sessionAbortController.abort();
  sessionAbortController = new AbortController();
  return sessionAbortController.signal;
}

export function getSessionAbortSignal(): AbortSignal {
  return sessionAbortController.signal;
}

export function getActiveRouterClient(): IRouterClient {
  return activeClient;
}

export function getLiveRouterClient(): HiLinkRouterClient {
  return liveClient;
}

export function getDemoRouterClient(): DemoRouterClient {
  return demoClient;
}

// ============================================================================
// 1. Telemetry Store
// ============================================================================

export interface TelemetryState {
  status: ConnectionStatus | null;
  signal: SignalInfo | null;
  deviceInfo: DeviceInfo | null;
  traffic: TrafficStats | null;
  monthly: MonthlyTraffic | null;
  plmn: PlmnInfo | null;
  wanIp: string | null;
  dataEnabled: boolean | null;
  netMode: NetModeInfo | null;
  antenna: AntennaInfo | null;
  devices: ConnectedDevice[] | null;
  signalHistory: SignalHistoryPoint[];
  lastTickAt: number | null;
}

function createEmptyTelemetry(): TelemetryState {
  return {
    status: null,
    signal: null,
    deviceInfo: null,
    traffic: null,
    monthly: null,
    plmn: null,
    wanIp: null,
    dataEnabled: null,
    netMode: null,
    antenna: null,
    devices: null,
    signalHistory: [],
    lastTickAt: null,
  };
}

class TelemetryStore {
  private state: TelemetryState = createEmptyTelemetry();
  private readonly listeners = new Set<Listener>();

  getSnapshot = (): TelemetryState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  patch(partial: Partial<TelemetryState>): void {
    const nextStatus = partial.status !== undefined ? partial.status : this.state.status;
    let nextSignal = partial.signal !== undefined ? partial.signal : this.state.signal;

    // Accurately reflect 4G+ CA on Huawei B525s-65a when CurrentNetworkTypeEx === 1011
    if (nextSignal && nextStatus && nextStatus.currentNetworkTypeEx === 1011 && nextSignal.networkType === '4G') {
      nextSignal = { ...nextSignal, networkType: '4G+' };
    }

    const nextWanIp =
      partial.wanIp !== undefined
        ? partial.wanIp
        : partial.deviceInfo?.wanIpAddress !== undefined
          ? partial.deviceInfo.wanIpAddress
          : this.state.wanIp;

    this.state = {
      ...this.state,
      ...partial,
      status: nextStatus,
      signal: nextSignal,
      wanIp: nextWanIp,
      lastTickAt: Date.now(),
    };
    this.emit();
  }

  pushSignalHistory(point: SignalHistoryPoint): void {
    const next = [...this.state.signalHistory, point];
    const trimmed =
      next.length > MAX_SIGNAL_HISTORY ? next.slice(next.length - MAX_SIGNAL_HISTORY) : next;
    this.state = {
      ...this.state,
      signalHistory: trimmed,
    };
    this.emit();
  }

  clear(): void {
    this.state = createEmptyTelemetry();
    this.emit();
  }
}

export const telemetryStore = new TelemetryStore();

// ============================================================================
// 2. Connection Store
// ============================================================================

export interface ConnectionState {
  mode: AppMode;
  phase: ConnectionPhase;
  routerHost: string;
  capabilities: RouterCapabilities | null;
  lastError: string | null;
  lastUpdated: number | null;
}

class ConnectionStore {
  private state: ConnectionState = {
    mode: initialMode,
    phase: initialMode === 'demo' ? 'DEMO' : 'IDLE',
    routerHost: initialHost,
    capabilities: null,
    lastError: null,
    lastUpdated: null,
  };

  private readonly listeners = new Set<Listener>();

  constructor() {
    liveClient.onAuthLost(() => {
      if (this.state.mode !== 'live') return;
      if (this.state.phase === 'UNAUTHENTICATED') return;
      this.setState({
        phase: 'UNAUTHENTICATED',
        lastError: 'انتهت جلسة الراوتر. يرجى تسجيل الدخول مجدداً.',
        lastUpdated: Date.now(),
      });
    });
  }

  getSnapshot = (): ConnectionState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private setState(partial: Partial<ConnectionState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener();
    }
  }

  setMode = (mode: AppMode): void => {
    if (this.state.mode === mode && this.state.phase !== 'IDLE') {
      return;
    }

    connectEpoch++;
    resetSessionAbort();
    telemetryStore.clear();
    persistStorage(STORAGE_MODE_KEY, mode);

    activeClient = mode === 'demo' ? demoClient : liveClient;
    activeClient.setHost(this.state.routerHost);

    this.setState({
      mode,
      phase: mode === 'demo' ? 'DEMO' : 'IDLE',
      capabilities: null,
      lastError: null,
      lastUpdated: Date.now(),
    });

    void this.connectAndVerify();
  };

  setHost = (host: string): void => {
    const normalized = host.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (!normalized) return;

    connectEpoch++;
    resetSessionAbort();
    telemetryStore.clear();
    persistStorage(STORAGE_HOST_KEY, normalized);

    liveClient.setHost(normalized);
    demoClient.setHost(normalized);

    this.setState({
      routerHost: normalized,
      phase: this.state.mode === 'demo' ? 'DEMO' : 'IDLE',
      capabilities: null,
      lastError: null,
      lastUpdated: Date.now(),
    });

    if (this.state.mode === 'live') {
      void this.connectAndVerify();
    }
  };

  connectAndVerify = async (): Promise<ConnectionPhase> => {
    const epoch = ++connectEpoch;
    const signal = resetSessionAbort();
    const currentMode = this.state.mode;

    if (currentMode === 'demo') {
      const capabilities = await demoClient.detectCapabilities(signal);
      if (epoch !== connectEpoch) return this.state.phase;
      this.setState({
        phase: 'DEMO',
        capabilities,
        lastError: null,
        lastUpdated: Date.now(),
      });
      return 'DEMO';
    }

    this.setState({
      phase: 'CONNECTING',
      lastError: null,
    });

    try {
      const loginState = await liveClient.checkLoginState(signal);
      if (epoch !== connectEpoch) return this.state.phase;

      if (!loginState.loggedIn) {
        this.setState({
          phase: 'UNAUTHENTICATED',
          capabilities: null,
          lastError: null,
          lastUpdated: Date.now(),
        });
        return 'UNAUTHENTICATED';
      }

      let capabilities: RouterCapabilities | null = null;
      try {
        capabilities = await liveClient.detectCapabilities(signal);
      } catch (capErr) {
        if (isRouterError(capErr) && capErr.code === 'AUTH_REQUIRED') {
          if (epoch !== connectEpoch) return this.state.phase;
          this.setState({
            phase: 'UNAUTHENTICATED',
            capabilities: null,
            lastError: capErr.message,
            lastUpdated: Date.now(),
          });
          return 'UNAUTHENTICATED';
        }
        if (isRouterError(capErr) && (capErr.code === 'OFFLINE' || capErr.code === 'TIMEOUT')) {
          throw capErr;
        }
      }

      if (epoch !== connectEpoch) return this.state.phase;

      this.setState({
        phase: 'AUTHENTICATED',
        capabilities,
        lastError: null,
        lastUpdated: Date.now(),
      });
      return 'AUTHENTICATED';
    } catch (err) {
      if (epoch !== connectEpoch) return this.state.phase;

      if (isRouterError(err) && err.code === 'AUTH_REQUIRED') {
        this.setState({
          phase: 'UNAUTHENTICATED',
          capabilities: null,
          lastError: err.message,
          lastUpdated: Date.now(),
        });
        return 'UNAUTHENTICATED';
      }

      const message = isRouterError(err)
        ? err.message
        : err instanceof Error
          ? err.message
          : 'تعذر الاتصال بالراوتر';

      this.setState({
        phase: 'OFFLINE',
        capabilities: null,
        lastError: message,
        lastUpdated: Date.now(),
      });
      return 'OFFLINE';
    }
  };

  login = async (username: string, password: string): Promise<LoginResult> => {
    const epoch = ++connectEpoch;
    const client = getActiveRouterClient();
    const result = await client.login(username, password);

    if (epoch !== connectEpoch) {
      return result;
    }

    if (!result.success) {
      this.setState({
        phase: this.state.mode === 'demo' ? 'DEMO' : 'UNAUTHENTICATED',
        lastError: result.message,
        lastUpdated: Date.now(),
      });
      return result;
    }

    const signal = resetSessionAbort();
    let capabilities: RouterCapabilities | null = null;
    try {
      capabilities = await client.detectCapabilities(signal);
    } catch {
      // Capabilities can be loaded later if a non-critical endpoint timed out
    }

    if (epoch !== connectEpoch) {
      return result;
    }

    this.setState({
      phase: this.state.mode === 'demo' ? 'DEMO' : 'AUTHENTICATED',
      capabilities,
      lastError: null,
      lastUpdated: Date.now(),
    });
    return result;
  };

  logout = async (): Promise<void> => {
    connectEpoch++;
    resetSessionAbort();
    await getActiveRouterClient().logout();
    telemetryStore.clear();
    this.setState({
      phase: this.state.mode === 'demo' ? 'DEMO' : 'UNAUTHENTICATED',
      capabilities: null,
      lastError: null,
      lastUpdated: Date.now(),
    });
  };

  markOffline = (errorMessage: string): void => {
    if (this.state.mode !== 'live') return;
    this.setState({
      phase: 'OFFLINE',
      lastError: errorMessage,
      lastUpdated: Date.now(),
    });
  };

  markAuthLost = (errorMessage = 'انتهت جلسة الدخول. يرجى إعادة تسجيل الدخول.'): void => {
    if (this.state.mode !== 'live') return;
    this.setState({
      phase: 'UNAUTHENTICATED',
      lastError: errorMessage,
      lastUpdated: Date.now(),
    });
  };
}

export const connectionStore = new ConnectionStore();

// ============================================================================
// 3. Toast Store
// ============================================================================

export interface ToastState {
  toasts: ToastItem[];
}

class ToastStore {
  private state: ToastState = { toasts: [] };
  private readonly listeners = new Set<Listener>();
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  private seq = 0;

  getSnapshot = (): ToastState => this.state;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  add(level: ToastLevel, title: string, message?: string, durationMs = 4000): string {
    const id = `toast-${++this.seq}-${Date.now()}`;
    const item: ToastItem = {
      id,
      level,
      title,
      message,
      createdAt: Date.now(),
      durationMs,
    };

    // Keep at most 5 visible toasts
    const next = [...this.state.toasts.slice(-4), item];
    this.state = { toasts: next };
    this.emit();

    if (durationMs > 0) {
      const timer = setTimeout(() => {
        this.dismiss(id);
      }, durationMs);
      this.timers.set(id, timer);
    }

    return id;
  }

  dismiss = (id: string): void => {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    const filtered = this.state.toasts.filter((t) => t.id !== id);
    if (filtered.length !== this.state.toasts.length) {
      this.state = { toasts: filtered };
      this.emit();
    }
  };

  clear = (): void => {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    if (this.state.toasts.length > 0) {
      this.state = { toasts: [] };
      this.emit();
    }
  };
}

export const toastStore = new ToastStore();

export const toast = {
  success: (title: string, message?: string, durationMs?: number) =>
    toastStore.add('success', title, message, durationMs ?? 3500),
  error: (title: string, message?: string, durationMs?: number) =>
    toastStore.add('error', title, message, durationMs ?? 5000),
  warning: (title: string, message?: string, durationMs?: number) =>
    toastStore.add('warning', title, message, durationMs ?? 4500),
  info: (title: string, message?: string, durationMs?: number) =>
    toastStore.add('info', title, message, durationMs ?? 3500),
  dismiss: (id: string) => toastStore.dismiss(id),
  clear: () => toastStore.clear(),
};

// ============================================================================
// 4. Selective React Hooks (`useSyncExternalStore`)
// ============================================================================

export function useConnection(): ConnectionState {
  return useSyncExternalStore(
    connectionStore.subscribe,
    connectionStore.getSnapshot,
    connectionStore.getSnapshot
  );
}

export function useTelemetry(): TelemetryState {
  return useSyncExternalStore(
    telemetryStore.subscribe,
    telemetryStore.getSnapshot,
    telemetryStore.getSnapshot
  );
}

export function useTelemetrySlice<T>(selector: (state: TelemetryState) => T): T {
  return useSyncExternalStore(
    telemetryStore.subscribe,
    () => selector(telemetryStore.getSnapshot()),
    () => selector(telemetryStore.getSnapshot())
  );
}

export function useToasts(): ToastItem[] {
  return useSyncExternalStore(
    toastStore.subscribe,
    () => toastStore.getSnapshot().toasts,
    () => toastStore.getSnapshot().toasts
  );
}
