export type AppMode = 'live' | 'demo';

export type ConnectionPhase =
  | 'DEMO'
  | 'IDLE'
  | 'CONNECTING'
  | 'OFFLINE'
  | 'UNAUTHENTICATED'
  | 'AUTHENTICATED';

export type PollScope = 'core' | 'signal' | 'traffic' | 'antenna' | 'devices';

export interface RouterCapabilities {
  modelName: string;
  supports5G: boolean;
  supportsBattery: boolean;
  supportsDualBandWifi: boolean;
  supportsAntennaSwitch: boolean;
  supported4gHex: string; // actual router 'All' LTE bitmask from /api/net/net-mode-list
  maxDlModulation: '64QAM' | '256QAM';
}

export interface LoginStateInfo {
  loggedIn: boolean;
  passwordType: number;
  username?: string;
}

export interface NetModeInfo {
  networkMode: string;
  networkBand: string;
  lteBand: string;
  networkOption?: string;
}

export interface SupportedBandsInfo {
  supported4gHex: string;
  supported4gBands: string[];
  access: string;
}

/** Huawei B525s-65a HiLink antenna enum: 0=Auto, 1=Internal, 2=External */
export type AntennaTypeCode = 0 | 1 | 2;

export interface AntennaInfo {
  type: AntennaTypeCode;
  status: string;
  port1?: string;
  port2?: string;
}

export interface SignalInfo {
  rssi: number;
  rsrp: number;
  rsrq: number;
  sinr: number;
  rscp: number;
  ecio: number;
  txpower: number;
  cellId: string;
  pci: string;
  lac: string;
  tac: string;
  enodebId: string;
  shortCellId: string;
  plmn: string;
  band: string;
  dlBandwidth: string;
  ulBandwidth: string;
  networkType: '2G' | '3G' | '4G' | '4G+' | '5G' | '';
  arfcn: string;
  dlMcs0?: string;
  dlMcs1?: string;
  ulMcs?: string;
  qam0?: string;
  qam1?: string;
  cqi0?: string;
  cqi1?: string;
  dlTbs0?: string;
  dlTbs1?: string;
  ulTbs?: string;
  txPowerDetail?: string;
  dlFreqMhz?: string;
  ulFreqMhz?: string;
  nrRsrp?: number;
  nrRsrq?: number;
  nrSinr?: number;
  nrTxPower?: string;
  nrBand?: string;
  nrEarfcn?: string;
  nrDlBw?: string;
  nrUlBw?: string;
  antennaStatus?: string;
}

export interface SignalHistoryPoint {
  timestamp: number;
  rsrp: number;
  sinr: number;
  rsrq: number;
  rssi: number;
  downloadRate: number;
  uploadRate: number;
}

export interface DeviceInfo {
  deviceName: string;
  imei: string;
  imsi: string;
  iccid: string;
  serialNumber: string;
  hardwareVersion: string;
  softwareVersion: string;
  webUIVersion: string;
  macAddress1: string;
  macAddress2: string;
  wifiMac0: string;
  wifiMac1: string;
  supportMode: string;
  productFamily: string;
  classify: string;
  bootTime?: string;
  wanIpAddress?: string;
  primaryDns?: string;
  secondaryDns?: string;
}

export interface TrafficStats {
  currentDownloadRate: number;
  currentUploadRate: number;
  currentDownload: number;
  currentUpload: number;
  totalDownload: number;
  totalUpload: number;
  currentConnectTime: number;
  totalConnectTime: number;
}

export interface MonthlyTraffic {
  currentMonthDownload: number;
  currentMonthUpload: number;
  monthDuration: number;
  monthLastClearTime: string;
  currentDayUsed: number;
  currentDayDuration: number;
}

export interface ConnectionStatus {
  connectionStatus: number;
  signalStrength: number;
  currentNetworkType: number;
  currentNetworkTypeEx: number;
  roamingStatus: number;
  simStatus: number;
  wifiStatus: number;
  currentWifiUser: number;
  totalWifiUser: number;
  batteryStatus: string;
  batteryLevel: string;
  batteryPercent: string;
  primaryDns?: string;
  secondaryDns?: string;
  endcStatus?: string;
}

export interface PlmnInfo {
  state: string;
  fullName: string;
  shortName: string;
  numeric: string;
  rat: string;
}

export interface ConnectedDevice {
  macAddress: string;
  ipAddress: string;
  hostName: string;
  associatedTime: string;
  associatedSsid: string;
  customName?: string;
  connectionType?: '2.4GHz' | '5GHz' | 'LAN' | 'Unknown';
  vendor?: string;
  deviceType?: 'mobile' | 'pc' | 'tv' | 'iot' | 'console' | 'router' | 'unknown';
  isRandomizedMac?: boolean;
  downloadRate?: number;
  uploadRate?: number;
  totalDataUsed?: string;
  signalStrength?: number;
  isBlocked?: boolean;
}

export interface WlanBandSettings {
  index: number;
  frequency: '2.4GHz' | '5GHz';
  enabled: boolean;
  ssid: string;
  hideSsid: boolean;
  channel: string;
  autoChannel: boolean;
  bandwidth: string;
  authMode: string;
  wpaEncryption: string;
  wpaPsk: string;
  wifiMode?: string;
  txPower?: string;
  isolated?: boolean;
}

export interface GuestWifiSettings {
  enabled: boolean;
  ssid: string;
  wpaPsk: string;
  duration: number;
  isolate: boolean;
}

export interface WlanSettings {
  wifi24: WlanBandSettings | null;
  wifi5: WlanBandSettings | null;
  guestWifi?: GuestWifiSettings | null;
}

export interface WlanBasicSettings {
  ssid: string;
  wifiEnable: boolean;
  wifiHide: boolean;
  wifiChannel: string;
  wifiAutoChannel: boolean;
  wifiBandwidth: string;
  wifiMode: string;
  wifiTxPwr: string;
  wifiIsolated: boolean;
}

export interface WlanSecuritySettings {
  authMode: string;
  wpaEncryptionModes: string;
  basicEncryptionModes: string;
  wpaPsk: string;
}

export interface BlockedHost {
  macAddress: string;
  hostName?: string;
  blockTime?: string;
}

export interface MacFilterSettings {
  /** 0 = Disabled, 1 = Whitelist, 2 = Blacklist */
  policy: 0 | 1 | 2;
  macList: string[];
}

export interface BandItem {
  id: string;
  name: string;
  frequency: string;
  hexValue: string;
  type: 'FDD' | 'TDD' | '5G-NR';
}

export type SignalQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'bad';

export interface SignalQualityResult {
  quality: SignalQuality;
  percent: number;
  color: string;
  label: string;
}

export type SmsBoxType = 1 | 2;

export interface SmsMessage {
  index: string;
  phone: string;
  content: string;
  date: string;
  type: number; // 1 = inbox, 2 = sent
  status: number; // 0 = unread, 1 = read
}

export interface SmsCount {
  localUnread: number;
  localInbox: number;
  localOutbox: number;
  localDraft: number;
  localDeleted: number;
  simUnread: number;
  simInbox: number;
  simOutbox: number;
  simDraft: number;
  localMax: number;
  simMax: number;
}

export interface LoginResult {
  success: boolean;
  message: string;
  code?: string;
}

export interface ActionResult {
  ok: boolean;
  error?: string;
  code?: string;
}

export interface UssdResponse {
  ok: boolean;
  response: string;
  error?: string;
  code?: string;
}

/** Legacy alias kept for compatibility with callers expecting UssdResult */
export interface UssdResult {
  content: string;
  type?: number;
  error?: boolean;
  code?: string;
}

export type ToastLevel = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  level: ToastLevel;
  title: string;
  message?: string;
  createdAt: number;
  durationMs: number;
}
