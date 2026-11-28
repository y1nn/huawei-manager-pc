import type {
  AntennaInfo,
  AntennaTypeCode,
  ConnectedDevice,
  ConnectionStatus,
  DeviceInfo,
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
  WlanBandSettings,
  WlanSettings,
} from './types';

/**
 * Isolated Demo Mode simulation data modeling a real Huawei B525s-65a (4G+ Cat6 CA B3+B28)
 * on Asiacell Iraq (PLMN 41805).
 * STRICT RULE: ONLY imported by `DemoRouterClient.ts` — NEVER by `HiLinkRouterClient.ts`.
 */

export interface DemoRouterState {
  wanIp: string;
  dataEnabled: boolean;
  downloadRate: number;
  uploadRate: number;
  sessionDownload: number;
  sessionUpload: number;
  totalDownload: number;
  totalUpload: number;
  connectTime: number;
  netMode: NetModeInfo & { primaryBand: string };
  antennaType: AntennaTypeCode;
  wlan: WlanSettings;
  devices: ConnectedDevice[];
  macFilter: MacFilterSettings;
  smsMessages: SmsMessage[];
  nextSmsIndex: number;
}

const B525_SUPPORTED_4G_HEX = '80080000C5'; // B1, B3, B7, B8, B20, B28, B38, B40
const B525_SUPPORTED_BANDS = ['B1', 'B3', 'B7', 'B8', 'B20', 'B28', 'B38', 'B40'];

export function createInitialDemoState(): DemoRouterState {
  return {
    wanIp: '10.87.26.179',
    dataEnabled: true,
    downloadRate: 8_400_000, // ~67 Mbps
    uploadRate: 2_100_000, // ~16.8 Mbps
    sessionDownload: 2_840_000_000,
    sessionUpload: 510_000_000,
    totalDownload: 68_400_000_000,
    totalUpload: 12_900_000_000,
    connectTime: 11_420,
    netMode: {
      networkMode: '03',
      networkBand: '3FFFFFFF',
      lteBand: '8000004', // B3 (1800) + B28 (700) CA
      primaryBand: '3',
    },
    antennaType: 0,
    wlan: {
      wifi24: {
        index: 0,
        frequency: '2.4GHz',
        enabled: true,
        ssid: 'HUAWEI-B525-2.4G',
        hideSsid: false,
        channel: '6',
        autoChannel: false,
        bandwidth: '20/40',
        authMode: 'WPA2-PSK',
        wpaEncryption: 'AES',
        wpaPsk: 'DemoB525#2026',
        wifiMode: 'b/g/n',
        txPower: '100',
        isolated: false,
      },
      wifi5: {
        index: 1,
        frequency: '5GHz',
        enabled: true,
        ssid: 'HUAWEI-B525-5G',
        hideSsid: false,
        channel: '36',
        autoChannel: true,
        bandwidth: '80',
        authMode: 'WPA2-PSK',
        wpaEncryption: 'AES',
        wpaPsk: 'DemoB525#2026',
        wifiMode: 'a/n/ac',
        txPower: '100',
        isolated: false,
      },
      guestWifi: null,
    },
    devices: [
      {
        hostName: 'Galaxy-S24-Ultra',
        ipAddress: '192.168.8.100',
        macAddress: 'DC:54:75:88:1A:3E',
        associatedTime: '02:18:40',
        associatedSsid: 'HUAWEI-B525-5G',
        connectionType: '5GHz',
        vendor: 'Samsung',
        deviceType: 'mobile',
      },
      {
        hostName: 'Desktop-Workstation',
        ipAddress: '192.168.8.101',
        macAddress: 'A0:36:BC:26:86:89',
        associatedTime: '06:42:15',
        associatedSsid: 'LAN',
        connectionType: 'LAN',
        vendor: 'Intel PC',
        deviceType: 'pc',
      },
      {
        hostName: 'iPhone-15-Pro',
        ipAddress: '192.168.8.102',
        macAddress: 'F0:18:98:3A:4B:5C',
        associatedTime: '01:05:12',
        associatedSsid: 'HUAWEI-B525-5G',
        connectionType: '5GHz',
        vendor: 'Apple',
        deviceType: 'mobile',
      },
      {
        hostName: 'LG-Smart-TV',
        ipAddress: '192.168.8.103',
        macAddress: '98:D6:F7:11:22:33',
        associatedTime: '09:30:00',
        associatedSsid: 'HUAWEI-B525-2.4G',
        connectionType: '2.4GHz',
        vendor: 'LG Electronics',
        deviceType: 'tv',
      },
      {
        hostName: 'PlayStation-5',
        ipAddress: '192.168.8.104',
        macAddress: '04:76:6E:99:88:77',
        associatedTime: '03:11:25',
        associatedSsid: 'LAN',
        connectionType: 'LAN',
        vendor: 'Sony (PlayStation 5)',
        deviceType: 'console',
      },
    ],
    macFilter: {
      policy: 2,
      macList: ['44:33:22:11:00:EE'],
    },
    smsMessages: [
      {
        index: '40001',
        phone: 'Asiacell',
        content: 'عزيزي المشترك، تم تفعيل باقة الإنترنت الشهرية 4G+ بنجاح. للاستعلام عن الرصيد اطلب *133#.',
        date: '2026-11-28 11:20:05',
        type: 1,
        status: 0,
      },
      {
        index: '40002',
        phone: '333',
        content: 'رصيد البيانات المتبقي لديك 74.5 GB صالحة لغاية 2026-12-28.',
        date: '2026-11-26 16:45:12',
        type: 1,
        status: 1,
      },
      {
        index: '40003',
        phone: 'Asiacell',
        content: 'أهلاً بك في شبكة آسيا سيل للجيل الرابع المطور +4G LTE-A.',
        date: '2026-11-22 09:10:00',
        type: 1,
        status: 1,
      },
      {
        index: '40004',
        phone: '333',
        content: '1',
        date: '2026-11-26 16:44:50',
        type: 2,
        status: 1,
      },
    ],
    nextSmsIndex: 40005,
  };
}

export function buildDemoCapabilities(): RouterCapabilities {
  return {
    modelName: 'B525s-65a',
    supports5G: false,
    supportsBattery: false,
    supportsDualBandWifi: true,
    supportsAntennaSwitch: true,
    supported4gHex: B525_SUPPORTED_4G_HEX,
    maxDlModulation: '64QAM',
  };
}

export function buildDemoSupportedBands(): SupportedBandsInfo {
  return {
    supported4gHex: B525_SUPPORTED_4G_HEX,
    supported4gBands: [...B525_SUPPORTED_BANDS],
    access: '010203',
  };
}

export function buildDemoPlmn(): PlmnInfo {
  return {
    state: '0',
    fullName: 'Asiacell',
    shortName: 'Asiacell',
    numeric: '41805',
    rat: '7',
  };
}

export function buildDemoDeviceInfo(state: DemoRouterState): DeviceInfo {
  return {
    deviceName: 'B525s-65a',
    imei: '864209031525651',
    imsi: '418050912345678',
    iccid: '8996405012345678901',
    serialNumber: 'S7N7S18914002525',
    hardwareVersion: 'WL1B520FM',
    softwareVersion: '11.191.61.01.1217',
    webUIVersion: '21.100.31.00.03',
    macAddress1: '70:89:CC:B5:25:65',
    macAddress2: '70:89:CC:B5:25:66',
    wifiMac0: '70:89:CC:B5:25:70',
    wifiMac1: '70:89:CC:B5:25:71',
    supportMode: 'LTE/WCDMA/GSM',
    productFamily: 'LTE',
    classify: 'cpe',
    bootTime: '14:22:10',
    wanIpAddress: state.dataEnabled ? state.wanIp : '',
    primaryDns: '1.1.1.1',
    secondaryDns: '8.8.8.8',
  };
}

export function buildDemoStatus(state: DemoRouterState): ConnectionStatus {
  const isCa =
    state.netMode.lteBand.toUpperCase() === '8000004' ||
    state.netMode.lteBand.toUpperCase() === '7FFFFFFFFFFFFFFF' ||
    state.netMode.lteBand.toUpperCase() === B525_SUPPORTED_4G_HEX;

  const wifiUsers = state.devices.filter((d) => d.connectionType !== 'LAN').length;
  return {
    connectionStatus: state.dataEnabled ? 901 : 902,
    signalStrength: state.dataEnabled ? 4 : 0,
    currentNetworkType: 19, // LTE
    currentNetworkTypeEx: isCa ? 1011 : 101, // 1011 = LTE-A 4G+ CA, 101 = LTE 4G
    roamingStatus: 0,
    simStatus: 1,
    wifiStatus: state.wlan.wifi24?.enabled || state.wlan.wifi5?.enabled ? 1 : 0,
    currentWifiUser: wifiUsers,
    totalWifiUser: state.devices.length,
    batteryStatus: '',
    batteryLevel: '',
    batteryPercent: '',
    primaryDns: '1.1.1.1',
    secondaryDns: '8.8.8.8',
  };
}

export function buildDemoSignal(state: DemoRouterState): SignalInfo {
  const jitter = (Math.random() - 0.5) * 2;
  const band = state.netMode.primaryBand || '3';
  const isB28 = band === '28';
  const isCa =
    state.netMode.lteBand.toUpperCase() === '8000004' ||
    state.netMode.lteBand.toUpperCase() === '7FFFFFFFFFFFFFFF' ||
    state.netMode.lteBand.toUpperCase() === B525_SUPPORTED_4G_HEX;

  const antBonus = state.antennaType === 2 ? 4 : 0;

  return {
    rssi: Math.round(-61 + antBonus + jitter),
    rsrp: Math.round(-87 + antBonus + jitter),
    rsrq: Math.round(-8 + jitter * 0.5),
    sinr: Math.round(17 + antBonus * 0.8 + jitter),
    rscp: 0,
    ecio: 0,
    txpower: Math.round(14 + jitter * 0.5),
    cellId: '34819331',
    pci: '184',
    lac: '15402',
    tac: '15402',
    enodebId: '136013',
    shortCellId: '3',
    plmn: '41805',
    band,
    dlBandwidth: isB28 ? '10MHz' : '20MHz',
    ulBandwidth: isB28 ? '10MHz' : '20MHz',
    networkType: isCa ? '4G+' : '4G',
    arfcn: isB28 ? '9410' : '1550',
    dlMcs0: '22',
    dlMcs1: '20',
    ulMcs: '16',
    qam0: '64QAM',
    qam1: '64QAM',
    cqi0: '13',
    cqi1: '12',
    dlTbs0: '22',
    dlTbs1: '20',
    ulTbs: '16',
    txPowerDetail: 'Pusch: 14 dBm, Pucch: 9 dBm',
    dlFreqMhz: isB28 ? '778.0 MHz' : '1840.0 MHz',
    ulFreqMhz: isB28 ? '723.0 MHz' : '1745.0 MHz',
    antennaStatus:
      state.antennaType === 2 ? 'External' : state.antennaType === 1 ? 'Internal' : 'Auto',
  };
}

export function stepDemoTraffic(state: DemoRouterState): TrafficStats {
  if (!state.dataEnabled) {
    return {
      currentDownloadRate: 0,
      currentUploadRate: 0,
      currentDownload: state.sessionDownload,
      currentUpload: state.sessionUpload,
      totalDownload: state.totalDownload,
      totalUpload: state.totalUpload,
      currentConnectTime: 0,
      totalConnectTime: 245_000,
    };
  }

  const delta = (Math.random() - 0.48) * 1_600_000;
  state.downloadRate = Math.max(1_800_000, Math.min(18_500_000, state.downloadRate + delta));
  state.uploadRate = Math.max(400_000, Math.min(4_500_000, state.uploadRate + delta * 0.22));
  const dlBytes = Math.round(state.downloadRate * 2);
  const ulBytes = Math.round(state.uploadRate * 2);
  state.sessionDownload += dlBytes;
  state.sessionUpload += ulBytes;
  state.totalDownload += dlBytes;
  state.totalUpload += ulBytes;
  state.connectTime += 2;

  return {
    currentDownloadRate: Math.round(state.downloadRate),
    currentUploadRate: Math.round(state.uploadRate),
    currentDownload: state.sessionDownload,
    currentUpload: state.sessionUpload,
    totalDownload: state.totalDownload,
    totalUpload: state.totalUpload,
    currentConnectTime: state.connectTime,
    totalConnectTime: 245_000 + state.connectTime,
  };
}

export function buildDemoMonthly(state: DemoRouterState): MonthlyTraffic {
  return {
    currentMonthDownload: state.totalDownload,
    currentMonthUpload: state.totalUpload,
    monthDuration: 86_400 * 12 + state.connectTime,
    monthLastClearTime: '2026-11-01 00:00:00',
    currentDayUsed: state.sessionDownload + state.sessionUpload,
    currentDayDuration: state.connectTime,
  };
}

export function buildDemoAntenna(state: DemoRouterState): AntennaInfo {
  const port = state.antennaType === 2 ? 'External' : 'Internal';
  const status =
    state.antennaType === 2 ? 'External' : state.antennaType === 1 ? 'Internal' : 'Auto';
  return {
    type: state.antennaType,
    status,
    port1: port,
    port2: port,
  };
}

export function rotateDemoWanIp(state: DemoRouterState): string {
  const o2 = Math.floor(80 + Math.random() * 40);
  const o3 = Math.floor(10 + Math.random() * 230);
  const o4 = Math.floor(2 + Math.random() * 250);
  state.wanIp = `10.${o2}.${o3}.${o4}`;
  return state.wanIp;
}

export function buildDemoSmsCount(state: DemoRouterState): SmsCount {
  const inbox = state.smsMessages.filter((m) => m.type === 1);
  const outbox = state.smsMessages.filter((m) => m.type === 2);
  const unread = inbox.filter((m) => m.status === 0).length;
  return {
    localUnread: unread,
    localInbox: inbox.length,
    localOutbox: outbox.length,
    localDraft: 0,
    localDeleted: 0,
    simUnread: 0,
    simInbox: 0,
    simOutbox: 0,
    simDraft: 0,
    localMax: 500,
    simMax: 50,
  };
}

export function getDemoSmsPage(
  state: DemoRouterState,
  boxType: SmsBoxType,
  page: number,
  count: number
): SmsMessage[] {
  const filtered = state.smsMessages.filter((m) => m.type === boxType);
  const start = Math.max(0, (page - 1) * count);
  return filtered.slice(start, start + count).map((m) => ({ ...m }));
}

export function cloneDemoWlan(state: DemoRouterState): WlanSettings {
  return {
    wifi24: state.wlan.wifi24 ? { ...state.wlan.wifi24 } : null,
    wifi5: state.wlan.wifi5 ? { ...state.wlan.wifi5 } : null,
    guestWifi: state.wlan.guestWifi ? { ...state.wlan.guestWifi } : null,
  };
}

export function updateDemoWlanBand(
  state: DemoRouterState,
  band: '2.4GHz' | '5GHz',
  patch: Partial<WlanBandSettings>
): void {
  if (band === '2.4GHz' && state.wlan.wifi24) {
    state.wlan.wifi24 = { ...state.wlan.wifi24, ...patch };
  } else if (band === '5GHz' && state.wlan.wifi5) {
    state.wlan.wifi5 = { ...state.wlan.wifi5, ...patch };
  }
}
