/**
 * Lightweight v2 compatibility facade around `appStore` (`useSyncExternalStore`).
 * New components should import directly from `../core/state/appStore` for granular subscriptions.
 */

import {
  connectionStore,
  getActiveRouterClient,
  useConnection,
  useTelemetry,
  useTelemetrySlice,
  useToasts,
  toast,
} from '../core/state/appStore';
import type { IRouterClient } from '../core/api/RouterClient';
import type { AppMode, ConnectionPhase, RouterCapabilities } from '../api/types';

export interface AppFacade {
  client: IRouterClient;
  host: string;
  setHost: (host: string) => void;
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  phase: ConnectionPhase;
  capabilities: RouterCapabilities | null;
  isDemo: boolean;
  setIsDemo: (demo: boolean) => void;
  isConnected: boolean;
  isLoggedIn: boolean;
  checkAuth: () => Promise<boolean>;
}

export function useApp(): AppFacade {
  const conn = useConnection();
  return {
    client: getActiveRouterClient(),
    host: conn.routerHost,
    setHost: connectionStore.setHost,
    mode: conn.mode,
    setMode: connectionStore.setMode,
    phase: conn.phase,
    capabilities: conn.capabilities,
    isDemo: conn.mode === 'demo',
    setIsDemo: (demo: boolean) => connectionStore.setMode(demo ? 'demo' : 'live'),
    isConnected: conn.phase === 'AUTHENTICATED' || conn.phase === 'DEMO',
    isLoggedIn: conn.phase === 'AUTHENTICATED' || conn.phase === 'DEMO',
    checkAuth: async () => {
      const phase = await connectionStore.connectAndVerify();
      return phase === 'AUTHENTICATED' || phase === 'DEMO';
    },
  };
}

export {
  connectionStore,
  getActiveRouterClient,
  useConnection,
  useTelemetry,
  useTelemetrySlice,
  useToasts,
  toast,
};
