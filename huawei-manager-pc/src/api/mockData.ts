import type {
  SignalInfo, DeviceInfo, TrafficStats, MonthlyTraffic,
  ConnectionStatus, ConnectedDevice, SmsMessage, SmsCount,
  WlanSettings, WlanBandSettings, WlanBasicSettings, WlanSecuritySettings,
  BlockedHost
} from './types';

let simDownloadRate = 24500000; // ~24.5 MB/s
let simUploadRate = 6200000;    // ~6.2 MB/s
let simSessionDownload = 3450000000; // 3.45 GB
let simSessionUpload = 820000000;   // 820 MB
let simConnectSeconds = 7420;
let simWanIp = '100.84.142.61';

export function getMockWanIp(): string {
  return simWanIp;
}

export function rotateMockWanIp(): string {
  const octet2 = Math.floor(64 + Math.random() * 63);
  const octet3 = Math.floor(10 + Math.random() * 240);
  const octet4 = Math.floor(2 + Math.random() * 250);
  simWanIp = `100.${octet2}.${octet3}.${octet4}`;
  return simWanIp;
}

export function getMockStatus(): ConnectionStatus {
  return {
    connectionStatus: 901,
    signalStrength: 5,
    currentNetworkType: 1011, // 5G
    roamingStatus: 0,
    simStatus: 1,
    wifiStatus: 1,
    currentWifiUser: 4,
    totalWifiUser: 5,
    batteryStatus: '1',
    batteryLevel: '4',
    batteryPercent: '95',
  };
}

// --- Mock Net Mode & Bands ---
let mockNetModeState = {
  networkMode: '03',
  networkBand: '3FFFFFFF',
  lteBand: '8000004',
  networkOption: '2',
  primaryBand: '3',
};

// --- Mock Antenna State ---
let mockAntennaState = {
  type: '0',
  port1: 'Internal',
  port2: 'Internal',
  status: 'Internal',
};

export function getMockNetMode(): { networkMode: string; networkBand: string; lteBand: string; networkOption?: string } {
  return { ...mockNetModeState };
}

export function setMockNetMode(
  networkMode: string,
  networkBand: string,
  lteBand: string,
  networkOption?: string,
  primaryBand?: string
): void {
  let pBand = primaryBand;
  if (!pBand && lteBand) {
    try {
      const val = BigInt('0x' + lteBand.replace(/^0x/i, ''));
      for (let i = 0; i < 70; i++) {
        if ((val & (BigInt(1) << BigInt(i))) !== BigInt(0)) {
          pBand = String(i + 1);
          break;
        }
      }
    } catch {
      /* ignore */
    }
  }

  mockNetModeState = {
    networkMode: networkMode || '03',
    networkBand: networkBand || '3FFFFFFF',
    lteBand: lteBand || mockNetModeState.lteBand,
    networkOption: networkOption ?? mockNetModeState.networkOption,
    primaryBand: pBand || mockNetModeState.primaryBand || '3',
  };
}

export function getMockAntennaState(): { type: string; port1: string; port2: string; status: string } {
  return { ...mockAntennaState };
}

export function setMockAntennaState(type: string): void {
  mockAntennaState.type = type;
  if (type === '0') {
    mockAntennaState.port1 = 'Auto';
    mockAntennaState.port2 = 'Auto';
    mockAntennaState.status = 'Auto (Internal)';
  } else if (type === '1') {
    mockAntennaState.port1 = 'Internal';
    mockAntennaState.port2 = 'Internal';
    mockAntennaState.status = 'Internal (Built-in)';
  } else if (type === '2') {
    mockAntennaState.port1 = 'External';
    mockAntennaState.port2 = 'Internal';
    mockAntennaState.status = 'Mix (Port 1 External)';
  } else if (type === '3') {
    mockAntennaState.port1 = 'Internal';
    mockAntennaState.port2 = 'External';
    mockAntennaState.status = 'Mix (Port 2 External)';
  } else if (type === '4') {
    mockAntennaState.port1 = 'External';
    mockAntennaState.port2 = 'External';
    mockAntennaState.status = 'Dual External (MIMO External)';
  }
}

export function getMockSignal(): SignalInfo {
  const noise = (Math.random() - 0.5) * 2;
  return {
    rssi: Math.round(-54 + noise),
    rsrp: Math.round(-76 + noise),
    rsrq: Math.round(-7 + noise * 0.5),
    sinr: Math.round(24 + noise),
    rscp: -72,
    ecio: -5,
    txpower: Math.round(12 + noise * 0.5),
    cellId: '38192451',
    pci: '248',
    lac: '4120',
    tac: '4120',
    enodebId: '149189',
    shortCellId: '67',
    plmn: '42001',
    band: mockNetModeState.primaryBand || '3',
    dlBandwidth: '20MHz',
    ulBandwidth: '20MHz',
    networkType: '5G',
    arfcn: '1850',
    dlMcs0: '24',
    dlMcs1: '22',
    ulMcs: '18',
    qam0: '256QAM',
    qam1: '256QAM',
    cqi0: '15',
    cqi1: '14',
    dlTbs0: '30',
    dlTbs1: '28',
    ulTbs: '23',
    txPowerDetail: 'Pusch: 12 dBm, Pucch: 8 dBm',
    dlFreqMhz: '1870.0 MHz',
    ulFreqMhz: '1775.0 MHz',
    nrRsrp: Math.round(-78 + noise),
    nrRsrq: Math.round(-8 + noise * 0.4),
    nrSinr: Math.round(22 + noise),
    nrTxPower: '14 dBm',
    nrBand: 'N78',
    nrEarfcn: '630000',
    nrDlBw: '100MHz',
    nrUlBw: '100MHz',
    antennaStatus: mockAntennaState.status || 'Internal',
  };
}

export function getMockTraffic(): TrafficStats {
  const delta = (Math.random() - 0.48) * 4000000;
  simDownloadRate = Math.max(5000000, Math.min(45000000, simDownloadRate + delta));
  simUploadRate = Math.max(1000000, Math.min(12000000, simUploadRate + delta * 0.25));
  simSessionDownload += Math.round(simDownloadRate * 0.8);
  simSessionUpload += Math.round(simUploadRate * 0.8);
  simConnectSeconds += 1;

  return {
    currentDownloadRate: Math.round(simDownloadRate),
    currentUploadRate: Math.round(simUploadRate),
    currentDownload: simSessionDownload,
    currentUpload: simSessionUpload,
    totalDownload: 42800000000,
    totalUpload: 9100000000,
    currentConnectTime: simConnectSeconds,
    totalConnectTime: 184500,
  };
}

export function getMockMonthly(): MonthlyTraffic {
  return {
    currentMonthDownload: 38400000000,
    currentMonthUpload: 7200000000,
    monthDuration: 86400 * 14,
    monthLastClearTime: '2026-08-01 00:00:00',
    currentDayUsed: 4200000000,
    currentDayDuration: 3600 * 12,
  };
}

export function getMockDeviceInfo(): DeviceInfo {
  return {
    deviceName: 'H122-373 (5G CPE Pro 2)',
    imei: '864209048123456',
    imsi: '420010987654321',
    iccid: '8996601234567890123',
    serialNumber: 'K3N7S20902001234',
    hardwareVersion: 'WL1H122M',
    softwareVersion: '11.0.2.1(H329SP2C00)',
    webUIVersion: '11.0.2.1(W2SP2C00)',
    macAddress1: '70:89:CC:A1:44:E2',
    macAddress2: '70:89:CC:A1:44:E3',
    wifiMac0: '70:89:CC:A1:44:F0',
    wifiMac1: '70:89:CC:A1:44:F1',
    supportMode: 'LTE/5G-NR',
    productFamily: 'Mobile Router',
    classify: 'cpe',
    wanIpAddress: simWanIp,
  };
}

// --- Mock Wi-Fi & Device Security State ---

let mockWlanSettingsState: WlanSettings = {
  wifi24: {
    index: 0,
    frequency: '2.4GHz',
    enabled: true,
    ssid: 'HUAWEI-5G-HOME-2.4G',
    hideSsid: false,
    channel: '6',
    autoChannel: false,
    bandwidth: '20/40',
    authMode: 'WPA2-PSK',
    wpaEncryption: 'AES',
    wpaPsk: 'Saqr@Wi-Fi#2026',
    wifiMode: 'b/g/n',
    txPower: '100',
    isolated: false,
  },
  wifi5: {
    index: 1,
    frequency: '5GHz',
    enabled: true,
    ssid: 'HUAWEI-5G-HOME-5G',
    hideSsid: false,
    channel: '36',
    autoChannel: true,
    bandwidth: '80',
    authMode: 'WPA2-PSK/WPA3-SAE',
    wpaEncryption: 'AES',
    wpaPsk: 'Saqr@Wi-Fi#2026',
    wifiMode: 'a/n/ac/ax',
    txPower: '100',
    isolated: false,
  },
  guestWifi: {
    enabled: false,
    ssid: 'HUAWEI-GUEST-2.4G',
    wpaPsk: 'Guest#Pass2026',
    duration: 4,
    isolate: true,
  },
};

let mockBlockedDevicesList: BlockedHost[] = [
  {
    macAddress: '44:33:22:11:00:EE',
    hostName: 'Suspicious-Cam-X',
    blockTime: '2026-10-25 21:10',
  },
];

let mockConnectedDevicesState: ConnectedDevice[] = [
  {
    hostName: 'iPhone-15-Pro',
    ipAddress: '192.168.8.100',
    macAddress: 'F0:18:98:3A:4B:5C',
    associatedTime: '03:45:12',
    associatedSsid: 'HUAWEI-5G-HOME-5G',
    connectionType: '5GHz',
    vendor: 'Apple',
    deviceType: 'mobile',
    downloadRate: 14500000,
    uploadRate: 3200000,
    totalDataUsed: '4.8 GB',
    signalStrength: 95,
  },
  {
    hostName: 'PC-Saqr-Workstation',
    ipAddress: '192.168.8.101',
    macAddress: 'A0:36:BC:26:86:89',
    associatedTime: '08:22:45',
    associatedSsid: 'LAN',
    connectionType: 'LAN',
    vendor: 'Intel PC',
    deviceType: 'pc',
    downloadRate: 28400000,
    uploadRate: 5900000,
    totalDataUsed: '18.2 GB',
    signalStrength: 100,
  },
  {
    hostName: 'Samsung-Galaxy-S24-Ultra',
    ipAddress: '192.168.8.102',
    macAddress: 'DC:54:75:88:1A:3E',
    associatedTime: '01:15:30',
    associatedSsid: 'HUAWEI-5G-HOME-5G',
    connectionType: '5GHz',
    vendor: 'Samsung',
    deviceType: 'mobile',
    downloadRate: 8200000,
    uploadRate: 1400000,
    totalDataUsed: '2.1 GB',
    signalStrength: 90,
  },
  {
    hostName: 'LG-OLED-65-C3',
    ipAddress: '192.168.8.103',
    macAddress: '98:D6:F7:11:22:33',
    associatedTime: '12:05:10',
    associatedSsid: 'HUAWEI-5G-HOME-5G',
    connectionType: '5GHz',
    vendor: 'LG Electronics',
    deviceType: 'tv',
    downloadRate: 16500000,
    uploadRate: 420000,
    totalDataUsed: '12.6 GB',
    signalStrength: 85,
  },
  {
    hostName: 'HUAWEI-MatePad-Pro',
    ipAddress: '192.168.8.104',
    macAddress: '48:46:FB:33:44:55',
    associatedTime: '05:30:20',
    associatedSsid: 'HUAWEI-5G-HOME-5G',
    connectionType: '5GHz',
    vendor: 'Huawei',
    deviceType: 'mobile',
    downloadRate: 3100000,
    uploadRate: 650000,
    totalDataUsed: '1.4 GB',
    signalStrength: 88,
  },
  {
    hostName: 'Xiaomi-Smart-AirPurifier',
    ipAddress: '192.168.8.105',
    macAddress: '50:EC:50:AA:BB:CC',
    associatedTime: '24:10:00',
    associatedSsid: 'HUAWEI-5G-HOME-2.4G',
    connectionType: '2.4GHz',
    vendor: 'Xiaomi',
    deviceType: 'iot',
    downloadRate: 24000,
    uploadRate: 12000,
    totalDataUsed: '180 MB',
    signalStrength: 78,
  },
  {
    hostName: 'PlayStation-5-Console',
    ipAddress: '192.168.8.106',
    macAddress: '04:76:6E:99:88:77',
    associatedTime: '02:40:50',
    associatedSsid: 'LAN',
    connectionType: 'LAN',
    vendor: 'Sony (PlayStation 5)',
    deviceType: 'console',
    downloadRate: 19800000,
    uploadRate: 2100000,
    totalDataUsed: '24.5 GB',
    signalStrength: 100,
  },
  {
    hostName: 'Guest-Phone-Private',
    ipAddress: '192.168.8.107',
    macAddress: '6A:44:89:12:34:56',
    associatedTime: '00:32:15',
    associatedSsid: 'HUAWEI-5G-HOME-2.4G',
    connectionType: '2.4GHz',
    vendor: 'عنوان خاص عشوائي (Private MAC)',
    deviceType: 'mobile',
    isRandomizedMac: true,
    downloadRate: 1200000,
    uploadRate: 180000,
    totalDataUsed: '420 MB',
    signalStrength: 65,
  },
];

export function getMockWlanSettings(): WlanSettings {
  return JSON.parse(JSON.stringify(mockWlanSettingsState));
}

export function updateMockWlanBand(index: number, partial: Partial<WlanBandSettings>): WlanSettings {
  if (index === 0) {
    mockWlanSettingsState.wifi24 = { ...mockWlanSettingsState.wifi24, ...partial };
  } else if (index === 1) {
    mockWlanSettingsState.wifi5 = { ...mockWlanSettingsState.wifi5, ...partial };
  }
  return getMockWlanSettings();
}

export function updateMockGuestWifi(partial: Partial<WlanSettings['guestWifi']>): WlanSettings {
  if (mockWlanSettingsState.guestWifi) {
    mockWlanSettingsState.guestWifi = { ...mockWlanSettingsState.guestWifi, ...partial } as any;
  }
  return getMockWlanSettings();
}

export function getMockWlanBasicSettings(): WlanBasicSettings {
  return {
    ssid: mockWlanSettingsState.wifi24.ssid,
    wifiEnable: mockWlanSettingsState.wifi24.enabled,
    wifiHide: mockWlanSettingsState.wifi24.hideSsid,
    wifiChannel: mockWlanSettingsState.wifi24.channel,
    wifiAutoChannel: mockWlanSettingsState.wifi24.autoChannel,
    wifiBandwidth: mockWlanSettingsState.wifi24.bandwidth,
    wifiMode: mockWlanSettingsState.wifi24.wifiMode || 'b/g/n',
    wifiTxPwr: mockWlanSettingsState.wifi24.txPower || '100',
    wifiIsolated: mockWlanSettingsState.wifi24.isolated || false,
  };
}

export function getMockWlanSecuritySettings(): WlanSecuritySettings {
  return {
    authMode: mockWlanSettingsState.wifi24.authMode,
    wpaEncryptionModes: mockWlanSettingsState.wifi24.wpaEncryption,
    basicEncryptionModes: 'NONE',
    wpaPsk: mockWlanSettingsState.wifi24.wpaPsk,
  };
}

export function getMockConnectedDevices(): ConnectedDevice[] {
  // Add realistic small rate fluctuation
  return mockConnectedDevicesState.map(d => {
    const factor = 0.85 + Math.random() * 0.3;
    return {
      ...d,
      downloadRate: d.downloadRate ? Math.round(d.downloadRate * factor) : 0,
      uploadRate: d.uploadRate ? Math.round(d.uploadRate * factor) : 0,
    };
  });
}

export function getMockBlockedDevices(): BlockedHost[] {
  return [...mockBlockedDevicesList];
}

export function mockBlockDevice(mac: string, hostName: string = ''): boolean {
  const upperMac = mac.toUpperCase();
  const existingDevice = mockConnectedDevicesState.find(d => d.macAddress.toUpperCase() === upperMac);
  const name = hostName || existingDevice?.hostName || 'جهاز محظور';

  // Remove from connected devices
  mockConnectedDevicesState = mockConnectedDevicesState.filter(d => d.macAddress.toUpperCase() !== upperMac);

  // Add to blocked list if not present
  if (!mockBlockedDevicesList.some(b => b.macAddress.toUpperCase() === upperMac)) {
    const now = new Date();
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    mockBlockedDevicesList.push({
      macAddress: upperMac,
      hostName: name,
      blockTime: dateStr,
    });
  }
  return true;
}

export function mockUnblockDevice(mac: string): boolean {
  const upperMac = mac.toUpperCase();
  const blockedItem = mockBlockedDevicesList.find(b => b.macAddress.toUpperCase() === upperMac);
  mockBlockedDevicesList = mockBlockedDevicesList.filter(b => b.macAddress.toUpperCase() !== upperMac);

  // Re-add to connected devices in mock mode if it was previously removed
  if (blockedItem) {
    mockConnectedDevicesState.push({
      hostName: blockedItem.hostName || 'Device-Reconnected',
      ipAddress: '192.168.8.' + Math.floor(110 + Math.random() * 50),
      macAddress: upperMac,
      associatedTime: '00:01:00',
      associatedSsid: 'HUAWEI-5G-HOME-5G',
      connectionType: '5GHz',
      vendor: 'جهاز شبكة',
      deviceType: 'mobile',
      downloadRate: 2500000,
      uploadRate: 500000,
      totalDataUsed: '10 MB',
      signalStrength: 80,
    });
  }
  return true;
}

export function getMockSmsList(): SmsMessage[] {
  return [
    {
      index: '1',
      phone: 'STC',
      content: 'عزيزي العميل، تم تجديد باقة 5G اللامحدودة بنجاح. الرصيد الحالي 100 ريال وتاريخ الانتهاء 2026-10-01.',
      date: '2026-09-01 14:22:10',
      type: 1,
      status: 0,
    },
    {
      index: '2',
      phone: '900',
      content: 'استهلاكك للبيانات هذا الأسبوع وصل إلى 45 جيجابايت بسرعات الجيل الخامس.',
      date: '2026-08-28 09:15:00',
      type: 1,
      status: 1,
    },
    {
      index: '3',
      phone: 'STC Pay',
      content: 'رمز التحقق لتسجيل الدخول في تطبيق STC هو: 8492. لا تشارك الرمز مع أي شخص.',
      date: '2026-08-25 18:40:22',
      type: 1,
      status: 1,
    }
  ];
}

export function getMockSmsCount(): SmsCount {
  return {
    localUnread: 1,
    localInbox: 3,
    localOutbox: 0,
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
