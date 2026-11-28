/**
 * MAC OUI Vendor, Hostname Classification, and Cached Custom Device Name Utility.
 * - Consistently normalizes MAC addresses (trimmed, uppercase, colon-delimited XX:XX:XX:XX:XX:XX).
 * - Combines OUI lookup with word-boundary hostname classification.
 * - Caches custom device names in memory to avoid localStorage JSON parsing on every poll.
 */

export type DeviceCategory = 'mobile' | 'pc' | 'tv' | 'iot' | 'console' | 'router' | 'unknown';

interface OuiEntry {
  vendor: string;
  defaultType: Exclude<DeviceCategory, 'unknown'>;
}

const MAC_OUI_MAP: Record<string, OuiEntry> = {
  // Apple Inc.
  'F0:18:98': { vendor: 'Apple', defaultType: 'mobile' },
  '00:17:F2': { vendor: 'Apple', defaultType: 'pc' },
  '3C:22:FB': { vendor: 'Apple', defaultType: 'pc' },
  '70:81:EB': { vendor: 'Apple', defaultType: 'mobile' },
  'AC:BC:32': { vendor: 'Apple', defaultType: 'pc' },
  'B8:E8:56': { vendor: 'Apple', defaultType: 'pc' },
  '40:B4:CD': { vendor: 'Apple', defaultType: 'mobile' },
  'A4:83:E7': { vendor: 'Apple', defaultType: 'pc' },
  '88:66:5A': { vendor: 'Apple', defaultType: 'pc' },
  'BC:D0:74': { vendor: 'Apple', defaultType: 'mobile' },
  'F4:F1:5A': { vendor: 'Apple', defaultType: 'mobile' },
  'FC:FC:48': { vendor: 'Apple', defaultType: 'pc' },
  '14:10:9F': { vendor: 'Apple', defaultType: 'pc' },
  '28:CF:E9': { vendor: 'Apple', defaultType: 'mobile' },
  '90:FD:61': { vendor: 'Apple', defaultType: 'mobile' },
  'A8:66:7F': { vendor: 'Apple', defaultType: 'mobile' },
  'DC:A9:04': { vendor: 'Apple', defaultType: 'mobile' },
  '38:F9:D3': { vendor: 'Apple', defaultType: 'pc' },
  '78:7B:8A': { vendor: 'Apple', defaultType: 'pc' },

  // Samsung Electronics
  'DC:54:75': { vendor: 'Samsung', defaultType: 'mobile' },
  '00:12:47': { vendor: 'Samsung', defaultType: 'mobile' },
  '50:01:D9': { vendor: 'Samsung', defaultType: 'tv' },
  '84:25:DB': { vendor: 'Samsung', defaultType: 'mobile' },
  '90:18:7C': { vendor: 'Samsung', defaultType: 'mobile' },
  'B4:07:F6': { vendor: 'Samsung', defaultType: 'mobile' },
  'C8:19:F7': { vendor: 'Samsung', defaultType: 'mobile' },
  '5C:0A:5B': { vendor: 'Samsung', defaultType: 'tv' },
  '30:CD:A7': { vendor: 'Samsung', defaultType: 'mobile' },
  '40:4E:36': { vendor: 'Samsung', defaultType: 'mobile' },
  '78:47:1D': { vendor: 'Samsung', defaultType: 'mobile' },
  'CC:07:AB': { vendor: 'Samsung', defaultType: 'mobile' },
  'E8:50:8B': { vendor: 'Samsung', defaultType: 'mobile' },
  'D0:22:BE': { vendor: 'Samsung', defaultType: 'mobile' },

  // Huawei Technologies & Honor
  '70:89:CC': { vendor: 'Huawei', defaultType: 'router' },
  '00:1E:10': { vendor: 'Huawei', defaultType: 'router' },
  '04:C0:6F': { vendor: 'Huawei', defaultType: 'mobile' },
  '24:DF:6A': { vendor: 'Huawei', defaultType: 'mobile' },
  '48:46:FB': { vendor: 'Huawei', defaultType: 'mobile' },
  '80:B6:55': { vendor: 'Huawei', defaultType: 'mobile' },
  '9C:28:40': { vendor: 'Huawei', defaultType: 'mobile' },
  'C8:D1:5E': { vendor: 'Huawei', defaultType: 'mobile' },
  'DC:D8:7C': { vendor: 'Huawei', defaultType: 'router' },
  'F8:E7:1E': { vendor: 'Huawei', defaultType: 'mobile' },
  '3C:CD:36': { vendor: 'Huawei', defaultType: 'mobile' },
  '08:7A:4C': { vendor: 'Huawei', defaultType: 'mobile' },
  'E0:19:54': { vendor: 'Huawei', defaultType: 'router' },
  'AC:E2:15': { vendor: 'Huawei', defaultType: 'router' },

  // Xiaomi Communications
  '34:80:0D': { vendor: 'Xiaomi', defaultType: 'mobile' },
  '64:09:80': { vendor: 'Xiaomi', defaultType: 'mobile' },
  '78:02:F8': { vendor: 'Xiaomi', defaultType: 'tv' },
  '8C:BE:BE': { vendor: 'Xiaomi', defaultType: 'mobile' },
  'A4:50:46': { vendor: 'Xiaomi', defaultType: 'mobile' },
  '50:EC:50': { vendor: 'Xiaomi', defaultType: 'iot' },
  '9C:99:A0': { vendor: 'Xiaomi', defaultType: 'mobile' },
  '58:44:98': { vendor: 'Xiaomi', defaultType: 'iot' },
  '74:51:BA': { vendor: 'Xiaomi', defaultType: 'mobile' },
  '28:6C:07': { vendor: 'Xiaomi', defaultType: 'iot' },

  // Sony Interactive & Electronics
  '00:04:1F': { vendor: 'Sony', defaultType: 'tv' },
  '00:13:15': { vendor: 'Sony', defaultType: 'tv' },
  '00:1D:BA': { vendor: 'Sony (PlayStation)', defaultType: 'console' },
  '04:76:6E': { vendor: 'Sony (PlayStation 5)', defaultType: 'console' },
  '70:9E:29': { vendor: 'Sony (PlayStation 4)', defaultType: 'console' },
  'FC:0F:E6': { vendor: 'Sony', defaultType: 'tv' },

  // LG Electronics
  '98:D6:F7': { vendor: 'LG Electronics', defaultType: 'tv' },
  '00:1C:62': { vendor: 'LG Electronics', defaultType: 'tv' },
  '10:F9:6F': { vendor: 'LG Electronics', defaultType: 'tv' },
  '20:21:A5': { vendor: 'LG Electronics', defaultType: 'tv' },
  '64:99:5D': { vendor: 'LG Electronics', defaultType: 'tv' },
  'A8:23:FE': { vendor: 'LG Electronics', defaultType: 'tv' },

  // Intel Corporation (PC / Laptops)
  'A0:36:BC': { vendor: 'Intel PC', defaultType: 'pc' },
  '00:13:02': { vendor: 'Intel PC', defaultType: 'pc' },
  '00:1B:21': { vendor: 'Intel PC', defaultType: 'pc' },
  '68:05:CA': { vendor: 'Intel PC', defaultType: 'pc' },
  '8C:70:5A': { vendor: 'Intel PC', defaultType: 'pc' },
  'B4:96:91': { vendor: 'Intel PC', defaultType: 'pc' },
  'C8:5B:76': { vendor: 'Intel PC', defaultType: 'pc' },
  'F8:63:3F': { vendor: 'Intel PC', defaultType: 'pc' },
  '34:02:86': { vendor: 'Intel PC', defaultType: 'pc' },
  '48:51:B7': { vendor: 'Intel PC', defaultType: 'pc' },

  // Microsoft Corporation
  '00:15:5D': { vendor: 'Microsoft Hyper-V', defaultType: 'pc' },
  '28:18:78': { vendor: 'Microsoft Surface', defaultType: 'pc' },
  '60:45:BD': { vendor: 'Microsoft (Xbox)', defaultType: 'console' },
  '7C:1E:52': { vendor: 'Microsoft (Xbox Series)', defaultType: 'console' },
  '98:5F:D3': { vendor: 'Microsoft Surface', defaultType: 'pc' },

  // Google LLC
  '00:1A:11': { vendor: 'Google', defaultType: 'mobile' },
  '3C:5A:37': { vendor: 'Google (Chromecast/Nest)', defaultType: 'iot' },
  '54:60:09': { vendor: 'Google (Pixel)', defaultType: 'mobile' },
  '94:EB:CD': { vendor: 'Google (Nest Audio)', defaultType: 'iot' },
  'F4:F5:D8': { vendor: 'Google (Pixel)', defaultType: 'mobile' },

  // Amazon.com
  '40:B4:F0': { vendor: 'Amazon (Fire TV)', defaultType: 'tv' },
  '44:65:0D': { vendor: 'Amazon (Echo)', defaultType: 'iot' },
  '68:37:E9': { vendor: 'Amazon (Kindle)', defaultType: 'mobile' },
  '74:75:48': { vendor: 'Amazon (Fire TV)', defaultType: 'tv' },
  'FC:65:DE': { vendor: 'Amazon (Echo Dot)', defaultType: 'iot' },

  // Dell Inc.
  '00:14:22': { vendor: 'Dell PC', defaultType: 'pc' },
  '18:03:73': { vendor: 'Dell PC', defaultType: 'pc' },
  '24:B6:FD': { vendor: 'Dell PC', defaultType: 'pc' },
  'B8:AC:6F': { vendor: 'Dell PC', defaultType: 'pc' },

  // HP (Hewlett-Packard)
  '00:16:35': { vendor: 'HP PC', defaultType: 'pc' },
  '00:25:B3': { vendor: 'HP PC', defaultType: 'pc' },
  '3C:D9:2B': { vendor: 'HP PC', defaultType: 'pc' },
  '68:B5:99': { vendor: 'HP PC', defaultType: 'pc' },

  // Lenovo / Motorola
  '00:0A:00': { vendor: 'Lenovo', defaultType: 'pc' },
  '08:71:90': { vendor: 'Lenovo ThinkPad', defaultType: 'pc' },
  '30:52:CB': { vendor: 'Lenovo', defaultType: 'pc' },
  '80:6E:6D': { vendor: 'Motorola', defaultType: 'mobile' },

  // ASUS (ASUSTek)
  '00:1B:FC': { vendor: 'ASUS', defaultType: 'pc' },
  '04:D4:C4': { vendor: 'ASUS ROG', defaultType: 'pc' },
  '2C:4D:54': { vendor: 'ASUS', defaultType: 'pc' },
  '70:8B:CD': { vendor: 'ASUS', defaultType: 'pc' },

  // OnePlus / Oppo / Realme / Vivo
  '70:BB:E9': { vendor: 'OnePlus', defaultType: 'mobile' },
  '90:2B:34': { vendor: 'OnePlus', defaultType: 'mobile' },
  'A4:C4:94': { vendor: 'Oppo', defaultType: 'mobile' },
  'C0:EE:FB': { vendor: 'Realme', defaultType: 'mobile' },
  'E8:07:BF': { vendor: 'Vivo', defaultType: 'mobile' },

  // Nintendo
  '00:09:BF': { vendor: 'Nintendo (Wii/Switch)', defaultType: 'console' },
  '34:AF:2C': { vendor: 'Nintendo Switch', defaultType: 'console' },
  '98:B6:E9': { vendor: 'Nintendo Switch', defaultType: 'console' },

  // Networking Gear
  '50:C7:BF': { vendor: 'TP-Link', defaultType: 'router' },
  '00:0A:EB': { vendor: 'TP-Link', defaultType: 'router' },
  '14:CC:20': { vendor: 'TP-Link', defaultType: 'router' },
  '50:D4:F7': { vendor: 'TP-Link', defaultType: 'router' },
  '74:03:BD': { vendor: 'TP-Link', defaultType: 'router' },
  '00:14:D1': { vendor: 'Trendnet', defaultType: 'router' },
  '00:1F:33': { vendor: 'Netgear', defaultType: 'router' },
  '20:E5:2A': { vendor: 'Netgear', defaultType: 'router' },
  '00:18:E7': { vendor: 'D-Link', defaultType: 'router' },
  '00:27:19': { vendor: 'Cisco', defaultType: 'router' },
  '48:8F:5A': { vendor: 'MikroTik', defaultType: 'router' },
  'DC:2C:6E': { vendor: 'MikroTik', defaultType: 'router' },

  // Raspberry Pi & Espressif IoT
  'B8:27:EB': { vendor: 'Raspberry Pi Foundation', defaultType: 'iot' },
  'DC:A6:32': { vendor: 'Raspberry Pi 4', defaultType: 'iot' },
  'E4:5F:01': { vendor: 'Raspberry Pi 4/5', defaultType: 'iot' },
  '24:0A:C4': { vendor: 'Espressif (IoT)', defaultType: 'iot' },
  '30:AE:A4': { vendor: 'Espressif (IoT)', defaultType: 'iot' },

  // Realtek
  '00:E0:4C': { vendor: 'Realtek NIC', defaultType: 'pc' },
  '28:EE:52': { vendor: 'Realtek NIC', defaultType: 'pc' },
  '54:EE:75': { vendor: 'Realtek NIC', defaultType: 'pc' },
};

export interface VendorInfo {
  vendor: string;
  deviceType: DeviceCategory;
  isRandomized: boolean;
  label: string;
}

interface HostnameHint {
  vendor?: string;
  label?: string;
  deviceType: Exclude<DeviceCategory, 'unknown'>;
}

/**
 * Normalizes any MAC format (`aa-bb-cc-dd-ee-ff`, `aabbccddeeff`, `aabb.ccdd.eeff`)
 * into canonical uppercase colon-delimited `AA:BB:CC:DD:EE:FF`.
 */
export function normalizeMac(mac: string): string {
  if (!mac) return '';
  const trimmed = mac.trim().toUpperCase();
  const hexOnly = trimmed.replace(/[^0-9A-F]/g, '');
  if (hexOnly.length === 12) {
    return hexOnly.match(/.{2}/g)!.join(':');
  }
  return trimmed.replace(/-/g, ':');
}

/**
 * Checks if the MAC address is Locally Administered (Randomized / Private).
 * Under IEEE 802, bit 1 (0x02) of the first octet indicates a locally administered address.
 */
export function isLocallyAdministeredMac(mac: string): boolean {
  const normalized = normalizeMac(mac);
  if (normalized.length < 2) return false;
  const firstByte = parseInt(normalized.slice(0, 2), 16);
  if (Number.isNaN(firstByte)) return false;
  return (firstByte & 0x02) !== 0;
}

// Word-boundary hostname matchers to prevent substring false positives ("ipcam" != "pc", "darwin" != "win", "netvision" != "tv")
const HOSTNAME_RULES: Array<{ pattern: RegExp; hint: HostnameHint }> = [
  // Consoles
  { pattern: /(?:^|[\s._-])(playstation|ps[345])(?:$|[\s._-\d])/i, hint: { vendor: 'Sony PlayStation', label: 'PlayStation', deviceType: 'console' } },
  { pattern: /(?:^|[\s._-])(xbox)(?:$|[\s._-\d])/i, hint: { vendor: 'Microsoft Xbox', label: 'Xbox', deviceType: 'console' } },
  { pattern: /(?:^|[\s._-])(nintendo|switch)(?:$|[\s._-\d])/i, hint: { vendor: 'Nintendo', label: 'Nintendo', deviceType: 'console' } },

  // Apple specific devices
  { pattern: /(?:^|[\s._-])(macbook|imac|mac-?mini|mac-?pro|mac-?studio)(?:$|[\s._-\d])/i, hint: { vendor: 'Apple', label: 'Apple Mac', deviceType: 'pc' } },
  { pattern: /(?:^|[\s._-])(apple-?tv)(?:$|[\s._-\d])/i, hint: { vendor: 'Apple', label: 'Apple TV', deviceType: 'tv' } },
  { pattern: /(?:^|[\s._-])(iphone|ipad)(?:$|[\s._-\d])/i, hint: { vendor: 'Apple', label: 'Apple', deviceType: 'mobile' } },

  // TVs
  { pattern: /(?:^|[\s._-])(smart-?tv|android-?tv|fire-?tv|bravia|webos|tizen|oled|qled|roku|tv)(?:$|[\s._-\d])/i, hint: { vendor: 'تلفزيون ذكي', label: 'Smart TV', deviceType: 'tv' } },

  // Routers / APs
  { pattern: /(?:^|[\s._-])(router|repeater|extender|mesh|mikrotik|tp-?link|openwrt|b525|b535|b818|h122|cpe)(?:$|[\s._-\d])/i, hint: { vendor: 'جهاز شبكة', label: 'Router / AP', deviceType: 'router' } },

  // IoT / Cameras / Smart Home
  { pattern: /(?:^|[\s._-])(ipcam|camera|cam|esp32|esp8266|tuya|shelly|sonoff|chromecast|nest|echo|alexa|raspberrypi|printer|epson|canon)(?:$|[\s._-\d])/i, hint: { vendor: 'جهاز ذكي (IoT)', label: 'IoT', deviceType: 'iot' } },

  // PCs & Laptops
  { pattern: /(?:^|[\s._-])(desktop|laptop|workstation|thinkpad|surface|windows|win1[01]|ubuntu|fedora|pc)(?:$|[\s._-\d])/i, hint: { vendor: 'كمبيوتر / لابتوب', label: 'PC / Laptop', deviceType: 'pc' } },

  // Mobile brands
  { pattern: /(?:^|[\s._-])(galaxy|samsung)(?:$|[\s._-\d])/i, hint: { vendor: 'Samsung', label: 'Samsung', deviceType: 'mobile' } },
  { pattern: /(?:^|[\s._-])(xiaomi|redmi|poco|mi-?phone)(?:$|[\s._-\d])/i, hint: { vendor: 'Xiaomi', label: 'Xiaomi', deviceType: 'mobile' } },
  { pattern: /(?:^|[\s._-])(huawei|honor)(?:$|[\s._-\d])/i, hint: { vendor: 'Huawei', label: 'Huawei', deviceType: 'mobile' } },
  { pattern: /(?:^|[\s._-])(pixel)(?:$|[\s._-\d])/i, hint: { vendor: 'Google Pixel', label: 'Pixel', deviceType: 'mobile' } },
  { pattern: /(?:^|[\s._-])(oneplus|oppo|realme|vivo|android)(?:$|[\s._-\d])/i, hint: { vendor: 'هاتف ذكي', label: 'Mobile', deviceType: 'mobile' } },
];

function inferFromHostname(hostName: string): HostnameHint | null {
  const trimmed = hostName.trim();
  if (!trimmed) return null;
  for (const rule of HOSTNAME_RULES) {
    if (rule.pattern.test(trimmed)) {
      return rule.hint;
    }
  }
  return null;
}

/**
 * Resolves vendor and device category by combining normalized MAC OUI and word-boundary hostname clues.
 */
export function resolveMacVendor(mac: string, hostName: string = ''): VendorInfo {
  const normalizedMac = normalizeMac(mac);
  if (!normalizedMac) {
    return {
      vendor: 'غير محدد',
      deviceType: 'unknown',
      isRandomized: false,
      label: 'جهاز غير معروف',
    };
  }

  const oui = normalizedMac.slice(0, 8);
  const isRandom = isLocallyAdministeredMac(normalizedMac);
  const hostHint = inferFromHostname(hostName);
  const ouiEntry = MAC_OUI_MAP[oui];

  // 1. Known hardware OUI — still allow hostname to refine deviceType (e.g. Apple OUI + MacBook -> pc)
  if (ouiEntry) {
    return {
      vendor: ouiEntry.vendor,
      deviceType: hostHint?.deviceType ?? ouiEntry.defaultType,
      isRandomized: false,
      label: ouiEntry.vendor,
    };
  }

  // 2. Randomized / Private MAC — do not blindly assume mobile without hostname evidence
  if (isRandom) {
    const vendor = hostHint?.vendor
      ? `${hostHint.vendor} (عنوان خاص)`
      : 'عنوان خاص عشوائي (Private MAC)';
    return {
      vendor,
      deviceType: hostHint?.deviceType ?? 'unknown',
      isRandomized: true,
      label: vendor,
    };
  }

  // 3. Unknown OUI — fall back to word-boundary hostname classification
  if (hostHint) {
    return {
      vendor: hostHint.vendor || 'جهاز شبكة',
      deviceType: hostHint.deviceType,
      isRandomized: false,
      label: hostHint.label || hostHint.vendor || 'جهاز شبكة',
    };
  }

  return {
    vendor: 'جهة غير معروفة',
    deviceType: 'unknown',
    isRandomized: false,
    label: 'جهاز شبكة',
  };
}

// ============================================================================
// In-Memory Cached Custom Device Names (Persisted in localStorage)
// ============================================================================

const CUSTOM_NAMES_KEY = 'hmanager_custom_device_names';
let customNamesCache: Record<string, string> | null = null;

function ensureCustomNamesCache(): Record<string, string> {
  if (customNamesCache !== null) {
    return customNamesCache;
  }

  const next: Record<string, string> = {};
  if (typeof localStorage !== 'undefined') {
    try {
      const raw = localStorage.getItem(CUSTOM_NAMES_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [key, val] of Object.entries(parsed as Record<string, unknown>)) {
            const normKey = normalizeMac(key);
            if (normKey && typeof val === 'string' && val.trim()) {
              next[normKey] = val.trim();
            }
          }
        }
      }
    } catch {
      // Ignore corrupt storage
    }
  }

  customNamesCache = next;
  return customNamesCache;
}

export function getCustomDeviceNames(): Record<string, string> {
  return { ...ensureCustomNamesCache() };
}

export function getCustomDeviceName(mac: string): string {
  const norm = normalizeMac(mac);
  if (!norm) return '';
  return ensureCustomNamesCache()[norm] || '';
}

export function setCustomDeviceName(mac: string, customName: string): void {
  const norm = normalizeMac(mac);
  if (!norm) return;

  const cache = ensureCustomNamesCache();
  const trimmed = customName.trim();
  if (trimmed) {
    cache[norm] = trimmed;
  } else {
    delete cache[norm];
  }

  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(CUSTOM_NAMES_KEY, JSON.stringify(cache));
    } catch {
      // Ignore storage quota errors
    }
  }
}

export function clearCustomDeviceNamesCache(): void {
  customNamesCache = null;
}
