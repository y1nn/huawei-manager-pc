import {
  buildDemoAntenna,
  buildDemoCapabilities,
  buildDemoDeviceInfo,
  buildDemoMonthly,
  buildDemoPlmn,
  buildDemoSignal,
  buildDemoSmsCount,
  buildDemoStatus,
  buildDemoSupportedBands,
  cloneDemoWlan,
  createInitialDemoState,
  getDemoSmsPage,
  rotateDemoWanIp,
  stepDemoTraffic,
  updateDemoWlanBand,
  type DemoRouterState,
} from '../../api/mockData';
import type {
  ActionResult,
  AntennaInfo,
  AntennaTypeCode,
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
import { getCustomDeviceName } from '../../utils/macVendors';
import type { IRouterClient, WlanBandKey } from './RouterClient';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function firstBandFromHex(lteBand: string): string | undefined {
  try {
    const clean = lteBand.replace(/^0x/i, '').toUpperCase();
    if (!clean || clean === '7FFFFFFFFFFFFFFF') return '3';
    const mask = BigInt(`0x${clean}`);
    for (let i = 0; i < 90; i++) {
      if ((mask & (BigInt(1) << BigInt(i))) !== BigInt(0)) {
        return String(i + 1);
      }
    }
  } catch {
    // Ignore invalid hex
  }
  return undefined;
}

/**
 * Fully isolated simulated Huawei B525s-65a (4G+ CA B3+B28, Asiacell Iraq 41805) client.
 * Never performs network I/O and never shares state with `HiLinkRouterClient`.
 */
export class DemoRouterClient implements IRouterClient {
  readonly mode = 'demo' as const;

  private host: string;
  private state: DemoRouterState;

  constructor(host = '192.168.8.1') {
    this.host = host;
    this.state = createInitialDemoState();
  }

  getHost(): string {
    return this.host;
  }

  setHost(host: string): void {
    const clean = host.trim();
    if (clean) this.host = clean;
  }

  onAuthLost(_listener: () => void): () => void {
    return () => {};
  }

  async checkLoginState(_signal?: AbortSignal): Promise<LoginStateInfo> {
    return { loggedIn: true, passwordType: 4, username: 'admin' };
  }

  async login(_username: string, _password: string): Promise<LoginResult> {
    await sleep(180);
    return { success: true, message: 'تم الدخول إلى وضع التجربة (Huawei B525s-65a)' };
  }

  async logout(): Promise<boolean> {
    return true;
  }

  async detectCapabilities(_signal?: AbortSignal): Promise<RouterCapabilities> {
    return buildDemoCapabilities();
  }

  async getStatus(_signal?: AbortSignal): Promise<ConnectionStatus> {
    return buildDemoStatus(this.state);
  }

  async getSignal(_signal?: AbortSignal): Promise<SignalInfo> {
    return buildDemoSignal(this.state);
  }

  async getDeviceInfo(_signal?: AbortSignal): Promise<DeviceInfo> {
    return buildDemoDeviceInfo(this.state);
  }

  async getTrafficStats(_signal?: AbortSignal): Promise<TrafficStats> {
    return stepDemoTraffic(this.state);
  }

  async getMonthlyStats(_signal?: AbortSignal): Promise<MonthlyTraffic> {
    return buildDemoMonthly(this.state);
  }

  async getCurrentPlmn(_signal?: AbortSignal): Promise<PlmnInfo> {
    return buildDemoPlmn();
  }

  async getWanIp(_signal?: AbortSignal): Promise<string> {
    return this.state.dataEnabled ? this.state.wanIp : '';
  }

  async getDataSwitch(_signal?: AbortSignal): Promise<boolean> {
    return this.state.dataEnabled;
  }

  async getNetMode(_signal?: AbortSignal): Promise<NetModeInfo> {
    return {
      networkMode: this.state.netMode.networkMode,
      networkBand: this.state.netMode.networkBand,
      lteBand: this.state.netMode.lteBand,
    };
  }

  async getSupportedBands(_signal?: AbortSignal): Promise<SupportedBandsInfo> {
    return buildDemoSupportedBands();
  }

  async setNetMode(
    networkMode: string,
    networkBand: string,
    lteBand: string,
    _networkOption?: string
  ): Promise<boolean> {
    await sleep(250);
    this.state.netMode = {
      networkMode: networkMode || '03',
      networkBand: networkBand || '3FFFFFFF',
      lteBand: lteBand || this.state.netMode.lteBand,
      primaryBand: firstBandFromHex(lteBand) ?? this.state.netMode.primaryBand,
    };
    return true;
  }

  async toggleData(enable: boolean): Promise<boolean> {
    await sleep(200);
    this.state.dataEnabled = enable;
    if (enable) {
      this.state.connectTime = 1;
    }
    return true;
  }

  async refreshDataConnection(): Promise<ActionResult> {
    this.state.dataEnabled = false;
    await sleep(600);
    rotateDemoWanIp(this.state);
    this.state.dataEnabled = true;
    this.state.connectTime = 1;
    return { ok: true };
  }

  async getAntennaType(): Promise<AntennaInfo | null> {
    return buildDemoAntenna(this.state);
  }

  async setAntennaType(type: AntennaTypeCode): Promise<ActionResult> {
    await sleep(180);
    this.state.antennaType = type;
    return { ok: true };
  }

  async getWlanSettings(): Promise<WlanSettings> {
    return cloneDemoWlan(this.state);
  }

  async saveWlanBand(band: WlanBandKey, settings: Partial<WlanBandSettings>): Promise<ActionResult> {
    await sleep(250);
    updateDemoWlanBand(this.state, band, settings);
    return { ok: true };
  }

  async getConnectedDevices(): Promise<ConnectedDevice[]> {
    return this.state.devices.map((d) => ({
      ...d,
      customName: getCustomDeviceName(d.macAddress) || d.customName,
    }));
  }

  async getMacFilter(): Promise<MacFilterSettings> {
    return {
      policy: this.state.macFilter.policy,
      macList: [...this.state.macFilter.macList],
    };
  }

  async blockDevice(mac: string): Promise<ActionResult> {
    const upper = mac.trim().toUpperCase();
    if (!upper) return { ok: false, error: 'عنوان MAC غير صالح' };
    this.state.devices = this.state.devices.filter((d) => d.macAddress.toUpperCase() !== upper);
    if (!this.state.macFilter.macList.includes(upper)) {
      this.state.macFilter.macList.push(upper);
    }
    this.state.macFilter.policy = 2;
    return { ok: true };
  }

  async unblockDevice(mac: string): Promise<ActionResult> {
    const upper = mac.trim().toUpperCase();
    this.state.macFilter.macList = this.state.macFilter.macList.filter((m) => m !== upper);
    if (this.state.macFilter.macList.length === 0) {
      this.state.macFilter.policy = 0;
    }
    return { ok: true };
  }

  async getSmsCount(): Promise<SmsCount> {
    return buildDemoSmsCount(this.state);
  }

  async getSmsList(boxType: SmsBoxType, page = 1, count = 20): Promise<SmsMessage[]> {
    return getDemoSmsPage(this.state, boxType, page, count);
  }

  async sendSms(phone: string, content: string): Promise<ActionResult> {
    await sleep(250);
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    this.state.smsMessages.unshift({
      index: String(this.state.nextSmsIndex++),
      phone: phone.trim(),
      content,
      date: dateStr,
      type: 2,
      status: 1,
    });
    return { ok: true };
  }

  async deleteSms(index: string): Promise<ActionResult> {
    this.state.smsMessages = this.state.smsMessages.filter((m) => m.index !== index);
    return { ok: true };
  }

  async markSmsRead(index: string): Promise<ActionResult> {
    const msg = this.state.smsMessages.find((m) => m.index === index);
    if (msg) msg.status = 1;
    return { ok: true };
  }

  async sendUssd(code: string): Promise<UssdResponse> {
    await sleep(450);
    const clean = code.trim();
    if (clean.includes('133') || clean.includes('100')) {
      return {
        ok: true,
        response: 'رصيد آسيا سيل الحالي: 14,500 دينار عراقي. باقة 4G+ نشطة حتى 2026-12-28 (المتبقي 74.5 GB).',
      };
    }
    return {
      ok: true,
      response: `تم استلام استجابة الشبكة للرمز ${clean} بنجاح (وضع التجربة).`,
    };
  }

  async reboot(): Promise<ActionResult> {
    await sleep(300);
    this.state.connectTime = 0;
    return { ok: true };
  }

  async shutdown(): Promise<ActionResult> {
    await sleep(300);
    return { ok: true };
  }

  async clearTrafficStats(): Promise<ActionResult> {
    this.state.sessionDownload = 0;
    this.state.sessionUpload = 0;
    this.state.totalDownload = 0;
    this.state.totalUpload = 0;
    return { ok: true };
  }
}
