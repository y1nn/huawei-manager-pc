import { useEffect } from 'react';
import type { PollScope } from '../../api/types';
import { isRouterError } from '../transport/RouterTransport';
import {
  connectionStore,
  getActiveRouterClient,
  telemetryStore,
  type TelemetryState,
} from './appStore';

const DEFAULT_INTERVAL_MS = 2500;
const SLOW_METADATA_TTL_MS = 30_000;
const MAX_CONSECUTIVE_FAILURES = 3;

interface CapacitorAppPluginLike {
  addListener?: (
    eventName: 'appStateChange',
    listener: (state: { isActive: boolean }) => void
  ) => Promise<{ remove: () => Promise<void> }> | { remove: () => void };
}

/**
 * Single centralized, visibility-aware, non-overlapping `setTimeout`-chained polling engine.
 * Prevents embedded router overload (B525s-65a) by polling only the scopes active for the
 * current route, pausing in background/offline/unauthenticated states, and applying backoff.
 */
export class PollingCoordinator {
  private activeScopes = new Set<PollScope>();
  private intervalMs = DEFAULT_INTERVAL_MS;
  private timerId: ReturnType<typeof setTimeout> | null = null;
  private inFlightController: AbortController | null = null;
  private isTickRunning = false;
  private isPageHidden = false;
  private isAppBackground = false;
  private consecutiveFailures = 0;
  private lastSlowMetaFetchAt = 0;
  private started = false;
  private lifecycleAttached = false;
  private unsubConnection: (() => void) | null = null;

  constructor() {
    if (typeof document !== 'undefined') {
      this.isPageHidden = document.visibilityState === 'hidden';
    }
    this.attachLifecycleListeners();
  }

  private attachLifecycleListeners(): void {
    if (this.lifecycleAttached) return;
    this.lifecycleAttached = true;

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }

    // Safely hook Capacitor App pause/resume without requiring `@capacitor/app` dependency
    if (typeof window !== 'undefined') {
      const capPlugins = (window as unknown as { Capacitor?: { Plugins?: { App?: CapacitorAppPluginLike } } })
        .Capacitor?.Plugins;
      const appPlugin = capPlugins?.App;
      if (appPlugin && typeof appPlugin.addListener === 'function') {
        try {
          void appPlugin.addListener('appStateChange', (state) => {
            this.isAppBackground = !state.isActive;
            if (this.isAppBackground) {
              this.pauseLoop();
            } else {
              this.resumeIfEligible(true);
            }
          });
        } catch {
          // App plugin unavailable
        }
      }
    }

    this.unsubConnection = connectionStore.subscribe(() => {
      const { phase } = connectionStore.getSnapshot();
      if (phase === 'AUTHENTICATED' || phase === 'DEMO') {
        this.consecutiveFailures = 0;
        this.lastSlowMetaFetchAt = 0;
        this.resumeIfEligible(true);
      } else {
        this.pauseLoop();
      }
    });
  }

  private handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.isPageHidden = document.visibilityState === 'hidden';
    if (this.isPageHidden) {
      this.pauseLoop();
    } else {
      this.resumeIfEligible(true);
    }
  };

  /**
   * Configures the active telemetry scopes for the current screen and optional poll interval.
   */
  setActiveScopes(scopes: PollScope[], intervalMs = DEFAULT_INTERVAL_MS): void {
    const nextScopes = new Set<PollScope>(scopes);
    const scopesChanged =
      nextScopes.size !== this.activeScopes.size ||
      Array.from(nextScopes).some((s) => !this.activeScopes.has(s));

    this.activeScopes = nextScopes;
    this.intervalMs = Math.max(1500, intervalMs);
    this.started = nextScopes.size > 0;

    if (nextScopes.size === 0) {
      this.pauseLoop();
      return;
    }

    if (scopesChanged) {
      this.resumeIfEligible(true);
    } else if (!this.timerId && !this.isTickRunning) {
      this.resumeIfEligible(false);
    }
  }

  /**
   * Triggers an immediate non-overlapping poll if eligible.
   */
  triggerNow(): void {
    if (!this.isEligibleToPoll()) return;
    if (this.isTickRunning) return;
    this.clearTimer();
    void this.runTick();
  }

  stop(): void {
    this.started = false;
    this.activeScopes.clear();
    this.pauseLoop();
  }

  destroy(): void {
    this.stop();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    this.unsubConnection?.();
    this.unsubConnection = null;
    this.lifecycleAttached = false;
  }

  private isEligibleToPoll(): boolean {
    if (!this.started || this.activeScopes.size === 0) return false;
    if (this.isPageHidden || this.isAppBackground) return false;
    const { phase } = connectionStore.getSnapshot();
    return phase === 'AUTHENTICATED' || phase === 'DEMO';
  }

  private clearTimer(): void {
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  private pauseLoop(): void {
    this.clearTimer();
    if (this.inFlightController) {
      this.inFlightController.abort();
      this.inFlightController = null;
    }
  }

  private resumeIfEligible(immediate: boolean): void {
    if (!this.isEligibleToPoll()) return;
    if (this.isTickRunning) return;
    this.clearTimer();
    if (immediate) {
      void this.runTick();
    } else {
      this.scheduleNext();
    }
  }

  private computeNextDelay(): number {
    if (this.consecutiveFailures === 0) return this.intervalMs;
    const multiplier = Math.min(4, Math.pow(1.6, this.consecutiveFailures));
    return Math.round(this.intervalMs * multiplier);
  }

  private scheduleNext(): void {
    this.clearTimer();
    if (!this.isEligibleToPoll()) return;
    const delay = this.computeNextDelay();
    this.timerId = setTimeout(() => {
      this.timerId = null;
      void this.runTick();
    }, delay);
  }

  private async runTick(): Promise<void> {
    if (!this.isEligibleToPoll() || this.isTickRunning) return;

    this.isTickRunning = true;
    const controller = new AbortController();
    this.inFlightController = controller;
    const signal = controller.signal;

    const client = getActiveRouterClient();
    const scopes = Array.from(this.activeScopes);
    const now = Date.now();
    const shouldFetchSlowMeta =
      now - this.lastSlowMetaFetchAt >= SLOW_METADATA_TTL_MS ||
      telemetryStore.getSnapshot().deviceInfo === null;

    const patch: Partial<TelemetryState> = {};
    const outcome: {
      fatalNetworkError: Error | null;
      authLost: boolean;
      succeededAny: boolean;
    } = {
      fatalNetworkError: null,
      authLost: false,
      succeededAny: false,
    };

    const runStep = async <T>(fn: () => Promise<T>, assign: (val: T) => void): Promise<void> => {
      if (signal.aborted || outcome.authLost) return;
      try {
        const value = await fn();
        if (!signal.aborted) {
          assign(value);
          outcome.succeededAny = true;
        }
      } catch (err) {
        if (signal.aborted) return;
        if (isRouterError(err)) {
          if (err.code === 'AUTH_REQUIRED') {
            outcome.authLost = true;
            return;
          }
          if (err.code === 'OFFLINE' || err.code === 'TIMEOUT') {
            outcome.fatalNetworkError = err;
          }
          // Non-fatal UNSUPPORTED / HILINK_ERROR for optional endpoints is ignored
          return;
        }
        outcome.fatalNetworkError = err instanceof Error ? err : new Error(String(err));
      }
    };

    try {
      // 1. Core status & metadata
      if (scopes.includes('core')) {
        await runStep(
          () => client.getStatus(signal),
          (v) => {
            patch.status = v;
          }
        );

        if (shouldFetchSlowMeta && !signal.aborted && !outcome.authLost && !outcome.fatalNetworkError) {
          await Promise.all([
            runStep(
              () => client.getDeviceInfo(signal),
              (v) => {
                patch.deviceInfo = v;
              }
            ),
            runStep(
              () => client.getCurrentPlmn(signal),
              (v) => {
                patch.plmn = v;
              }
            ),
            runStep(
              () => client.getDataSwitch(signal),
              (v) => {
                patch.dataEnabled = v;
              }
            ),
            runStep(
              () => client.getNetMode(signal),
              (v) => {
                patch.netMode = v;
              }
            ),
          ]);
          if (!outcome.fatalNetworkError && !outcome.authLost) {
            this.lastSlowMetaFetchAt = now;
          }
        }
      }

      // 2. Cellular Signal
      if (scopes.includes('signal') && !outcome.authLost && !outcome.fatalNetworkError) {
        await runStep(
          () => client.getSignal(signal),
          (v) => {
            patch.signal = v;
          }
        );
      }

      // 3. Traffic & Monthly Stats
      if (scopes.includes('traffic') && !outcome.authLost && !outcome.fatalNetworkError) {
        await runStep(
          () => client.getTrafficStats(signal),
          (v) => {
            patch.traffic = v;
          }
        );
        if (shouldFetchSlowMeta && !outcome.authLost && !outcome.fatalNetworkError) {
          await runStep(
            () => client.getMonthlyStats(signal),
            (v) => {
              patch.monthly = v;
            }
          );
        }
      }

      // 4. Antenna
      if (scopes.includes('antenna') && !outcome.authLost && !outcome.fatalNetworkError) {
        await runStep(
          () => client.getAntennaType(signal),
          (v) => {
            patch.antenna = v;
          }
        );
      }

      // 5. Connected Devices
      if (scopes.includes('devices') && !outcome.authLost && !outcome.fatalNetworkError) {
        await runStep(
          () => client.getConnectedDevices(signal),
          (v) => {
            patch.devices = v;
          }
        );
      }

      if (signal.aborted) return;

      if (outcome.authLost) {
        this.consecutiveFailures = 0;
        connectionStore.markAuthLost();
        return;
      }

      if (outcome.succeededAny) {
        this.consecutiveFailures = 0;
        telemetryStore.patch(patch);

        const snap = telemetryStore.getSnapshot();
        if (patch.signal || patch.traffic) {
          telemetryStore.pushSignalHistory({
            timestamp: Date.now(),
            rsrp: snap.signal?.rsrp ?? 0,
            sinr: snap.signal?.sinr ?? 0,
            rsrq: snap.signal?.rsrq ?? 0,
            rssi: snap.signal?.rssi ?? 0,
            downloadRate: snap.traffic?.currentDownloadRate ?? 0,
            uploadRate: snap.traffic?.currentUploadRate ?? 0,
          });
        }
      } else if (outcome.fatalNetworkError) {
        this.consecutiveFailures++;
        if (this.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          connectionStore.markOffline(
            outcome.fatalNetworkError.message || 'فقد الاتصال بالراوتر بعد عدة محاولات'
          );
          return;
        }
      }
    } finally {
      if (this.inFlightController === controller) {
        this.inFlightController = null;
      }
      this.isTickRunning = false;
      this.scheduleNext();
    }
  }
}

export const pollingCoordinator = new PollingCoordinator();

/**
 * Convenience React hook for route-scoped polling.
 * Automatically updates `pollingCoordinator` when a screen mounts/unmounts.
 */
export function usePollingScopes(scopes: PollScope[], intervalMs = DEFAULT_INTERVAL_MS): void {
  const scopeKey = scopes.slice().sort().join(',');

  useEffect(() => {
    const parsed = scopeKey ? (scopeKey.split(',') as PollScope[]) : [];
    pollingCoordinator.setActiveScopes(parsed, intervalMs);
    return () => {
      pollingCoordinator.setActiveScopes([]);
    };
  }, [scopeKey, intervalMs]);
}
