import { Capacitor, registerPlugin } from '@capacitor/core';

export interface NativeRouterRequestOptions {
  url: string;
  method: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  connectTimeoutMs?: number;
  readTimeoutMs?: number;
}

export interface NativeRouterResponse {
  status: number;
  body: string;
  setCookie?: string;
  token?: string;
  tokenOne?: string;
  tokenTwo?: string;
}

export interface NativeTcpPingOptions {
  host: string;
  port: number;
  timeoutMs?: number;
}

export interface NativeTcpPingResult {
  ok: boolean;
  latencyMs: number | null;
  error?: string;
}

export interface NativeShareTextFileOptions {
  filename: string;
  content: string;
  mimeType: string;
  title?: string;
}

export interface NativeShareTextFileResult {
  ok: boolean;
}

export interface BackgroundGuardStartOptions {
  routerHost: string;
  cookie?: string;
  targetSubnet?: string;
  preferredEnodeb?: number;
  preferredPci?: number;
  intervalSec?: number;
}

export interface BackgroundGuardActionResult {
  ok: boolean;
  running: boolean;
  error?: string;
}

export interface BackgroundGuardStatus {
  running: boolean;
  routerHost: string | null;
  targetSubnet: string | null;
  preferredEnodeb: number | null;
  preferredPci: number | null;
  lastEnodeb: number | null;
  lastPci: number | null;
  lastWanIp: string | null;
  lastCheckAt: number | null;
  alertCount: number;
  lastError: string | null;
}

export interface HuaweiNetPlugin {
  routerRequest(options: NativeRouterRequestOptions): Promise<NativeRouterResponse>;
  tcpPing(options: NativeTcpPingOptions): Promise<NativeTcpPingResult>;
  shareTextFile(options: NativeShareTextFileOptions): Promise<NativeShareTextFileResult>;
  startBackgroundGuard(options: BackgroundGuardStartOptions): Promise<BackgroundGuardActionResult>;
  stopBackgroundGuard(): Promise<BackgroundGuardActionResult>;
  getBackgroundGuardStatus(): Promise<BackgroundGuardStatus>;
}

export const HuaweiNet = registerPlugin<HuaweiNetPlugin>('HuaweiNet');

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}
