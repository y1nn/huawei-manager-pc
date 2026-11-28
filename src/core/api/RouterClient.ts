import type {
  ActionResult,
  AntennaInfo,
  AntennaTypeCode,
  AppMode,
  ConnectedDevice,
  ConnectionStatus,
  DeviceInfo,
  LoginResult,
  LoginStateInfo,
  MacFilterSettings,
  MonthlyTraffic,
  NetModeInfo,
  PlmnInfo,
  RouterCapabilities,
  SignalInfo,
  SmsBoxType,
  SmsCount,
  SmsMessage,
  SupportedBandsInfo,
  TrafficStats,
  UssdResponse,
  WlanBandSettings,
  WlanSettings,
} from '../../api/types';

export type WlanBandKey = '2.4GHz' | '5GHz';

export interface IRouterClient {
  readonly mode: AppMode;

  getHost(): string;
  setHost(host: string): void;
  onAuthLost(listener: () => void): () => void;

  // Auth & Capabilities
  checkLoginState(signal?: AbortSignal): Promise<LoginStateInfo>;
  login(username: string, password: string): Promise<LoginResult>;
  logout(): Promise<boolean>;
  detectCapabilities(signal?: AbortSignal): Promise<RouterCapabilities>;

  // Telemetry & Info
  getStatus(signal?: AbortSignal): Promise<ConnectionStatus>;
  getSignal(signal?: AbortSignal): Promise<SignalInfo>;
  getDeviceInfo(signal?: AbortSignal): Promise<DeviceInfo>;
  getTrafficStats(signal?: AbortSignal): Promise<TrafficStats>;
  getMonthlyStats(signal?: AbortSignal): Promise<MonthlyTraffic>;
  getCurrentPlmn(signal?: AbortSignal): Promise<PlmnInfo>;
  getWanIp(signal?: AbortSignal): Promise<string>;
  getDataSwitch(signal?: AbortSignal): Promise<boolean>;

  // Band & Network
  getNetMode(signal?: AbortSignal): Promise<NetModeInfo>;
  getSupportedBands(signal?: AbortSignal): Promise<SupportedBandsInfo>;
  setNetMode(
    networkMode: string,
    networkBand: string,
    lteBand: string,
    networkOption?: string
  ): Promise<boolean>;
  toggleData(enable: boolean): Promise<boolean>;
  refreshDataConnection(signal?: AbortSignal): Promise<ActionResult>;

  // Antenna
  getAntennaType(signal?: AbortSignal): Promise<AntennaInfo | null>;
  setAntennaType(type: AntennaTypeCode): Promise<ActionResult>;

  // Wi-Fi & Devices
  getWlanSettings(signal?: AbortSignal): Promise<WlanSettings>;
  saveWlanBand(band: WlanBandKey, settings: Partial<WlanBandSettings>): Promise<ActionResult>;
  getConnectedDevices(signal?: AbortSignal): Promise<ConnectedDevice[]>;
  getMacFilter(signal?: AbortSignal): Promise<MacFilterSettings>;
  blockDevice(mac: string): Promise<ActionResult>;
  unblockDevice(mac: string): Promise<ActionResult>;

  // SMS & USSD
  getSmsCount(signal?: AbortSignal): Promise<SmsCount>;
  getSmsList(
    boxType: SmsBoxType,
    page?: number,
    count?: number,
    signal?: AbortSignal
  ): Promise<SmsMessage[]>;
  sendSms(phone: string, content: string): Promise<ActionResult>;
  deleteSms(index: string): Promise<ActionResult>;
  markSmsRead(index: string): Promise<ActionResult>;
  sendUssd(code: string, signal?: AbortSignal): Promise<UssdResponse>;

  // Device Control
  reboot(): Promise<ActionResult>;
  shutdown(): Promise<ActionResult>;
  clearTrafficStats(): Promise<ActionResult>;
}
