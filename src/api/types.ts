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
  // Advanced Cellular Metrics (from Huawei Web Engine)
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
  roamingStatus: number;
  simStatus: number;
  wifiStatus: number;
  currentWifiUser: number;
  totalWifiUser: number;
  batteryStatus: string;
  batteryLevel: string;
  batteryPercent: string;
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
  wifi24: WlanBandSettings;
  wifi5: WlanBandSettings;
  guestWifi?: GuestWifiSettings;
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
  policy: number;
  macList: string[];
}

export interface BandItem {
  id: string;
  name: string;
  frequency: string;
  hexValue: string;
  type: 'FDD' | 'TDD' | '5G-NR';
}

export interface AuthState {
  isLoggedIn: boolean;
  sessionId: string;
  token: string;
  passwordType: number;
}

export interface RouterConfig {
  host: string;
  username: string;
  password: string;
}

export type SignalQuality = 'excellent' | 'good' | 'fair' | 'poor' | 'bad';

export interface SignalQualityResult {
  quality: SignalQuality;
  percent: number;
  color: string;
  label: string;
}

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

export interface UssdResult {
  content: string;
  type?: number;
  error?: boolean;
  code?: string;
}
