/**
 * Clean v2 API facade & re-export barrel.
 * Replaces the legacy monolithic HuaweiAPI implementation so all callers route through
 * the strict `IRouterClient` architecture (`HiLinkRouterClient` vs `DemoRouterClient`).
 */

export type { IRouterClient, WlanBandKey } from '../core/api/RouterClient';
export { HiLinkRouterClient } from '../core/api/HiLinkRouterClient';
export { DemoRouterClient } from '../core/api/DemoRouterClient';
export {
  RouterError,
  isRouterError,
  escapeXml,
  parseHiLinkXml,
  WebProxyTransport,
  AndroidNativeTransport,
  createDefaultTransport,
  type RouterErrorCode,
  type IRouterTransport,
  type TransportRequest,
  type TransportResponse,
} from '../core/transport/RouterTransport';
export { HuaweiNet, isNativeAndroid } from '../core/transport/nativeNet';
export { sha256Hex, base64Encode, computeHiLinkPassword } from '../core/crypto/sha256';
export {
  connectionStore,
  telemetryStore,
  toastStore,
  toast,
  getActiveRouterClient,
  getLiveRouterClient,
  getDemoRouterClient,
  useConnection,
  useTelemetry,
  useTelemetrySlice,
  useToasts,
  type ConnectionState,
  type TelemetryState,
  type ToastState,
} from '../core/state/appStore';
export {
  pollingCoordinator,
  PollingCoordinator,
  usePollingScopes,
} from '../core/state/PollingCoordinator';

export type { LoginResult } from './types';
