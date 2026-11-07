/**
 * Comprehensive MAC OUI Vendor and Device Classification Utility
 * Covers major smartphone, computer, TV, gaming, and IoT manufacturers.
 */

// Popular OUI Prefix (first 3 octets formatted as XX:XX:XX)
const MAC_OUI_MAP: Record<string, { vendor: string; defaultType: 'mobile' | 'pc' | 'tv' | 'iot' | 'console' | 'router' }> = {
  // Apple Inc.
  'F0:18:98': { vendor: 'Apple', defaultType: 'mobile' },
  '00:17:F2': { vendor: 'Apple', defaultType: 'pc' },
  '3C:22:FB': { vendor: 'Apple', defaultType: 'mobile' },
  '70:81:EB': { vendor: 'Apple', defaultType: 'mobile' },
  'AC:BC:32': { vendor: 'Apple', defaultType: 'pc' },
  'B8:E8:56': { vendor: 'Apple', defaultType: 'mobile' },
  '40:B4:CD': { vendor: 'Apple', defaultType: 'mobile' },
  'A4:83:E7': { vendor: 'Apple', defaultType: 'mobile' },
  '88:66:5A': { vendor: 'Apple', defaultType: 'mobile' },
  'BC:D0:74': { vendor: 'Apple', defaultType: 'mobile' },
  'F4:F1:5A': { vendor: 'Apple', defaultType: 'mobile' },
  'FC:FC:48': { vendor: 'Apple', defaultType: 'pc' },
  '14:10:9F': { vendor: 'Apple', defaultType: 'mobile' },
  '28:CF:E9': { vendor: 'Apple', defaultType: 'mobile' },
  '90:FD:61': { vendor: 'Apple', defaultType: 'mobile' },
  'A8:66:7F': { vendor: 'Apple', defaultType: 'mobile' },
  'DC:A9:04': { vendor: 'Apple', defaultType: 'mobile' },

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

  // Asus (ASUSTek)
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

  // Networking Gear (TP-Link, Netgear, D-Link, Cisco)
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

  // Raspberry Pi
  'B8:27:EB': { vendor: 'Raspberry Pi Foundation', defaultType: 'iot' },
  'DC:A6:32': { vendor: 'Raspberry Pi 4', defaultType: 'iot' },
  'E4:5F:01': { vendor: 'Raspberry Pi 4/5', defaultType: 'iot' },

  // Realtek
  '00:E0:4C': { vendor: 'Realtek NIC', defaultType: 'pc' },
  '28:EE:52': { vendor: 'Realtek NIC', defaultType: 'pc' },
  '54:EE:75': { vendor: 'Realtek NIC', defaultType: 'pc' },
};

export interface VendorInfo {
  vendor: string;
  deviceType: 'mobile' | 'pc' | 'tv' | 'iot' | 'console' | 'router' | 'unknown';
  isRandomized: boolean;
  label: string;
}

/**
 * Checks if the MAC address is a Locally Administered (Randomized / Private) address.
 * Under IEEE 802, if bit 1 of the first octet is 1 (e.g., x2, x6, xA, xE), it is private/randomized.
 */
export function isLocallyAdministeredMac(mac: string): boolean {
  if (!mac || mac.length < 2) return false;
  const firstByte = parseInt(mac.slice(0, 2), 16);
  if (isNaN(firstByte)) return false;
  return (firstByte & 0x02) !== 0;
}

/**
 * Resolves vendor and device category from MAC address.
 */
export function resolveMacVendor(mac: string, hostName: string = ''): VendorInfo {
  if (!mac) {
    return {
      vendor: 'غير محدد',
      deviceType: 'unknown',
      isRandomized: false,
      label: 'جهاز غير معروف'
    };
  }

  const cleanMac = mac.replace(/[:-]/g, ':').toUpperCase();
  const oui = cleanMac.slice(0, 8);
  const isRandom = isLocallyAdministeredMac(cleanMac);

  // Check known OUI database
  if (MAC_OUI_MAP[oui]) {
    const info = MAC_OUI_MAP[oui];
    return {
      vendor: info.vendor,
      deviceType: info.defaultType,
      isRandomized: false,
      label: info.vendor
    };
  }

  // If locally administered / private randomized address (iOS Private Wi-Fi, Android Random MAC, Windows Random MAC)
  if (isRandom) {
    // Check if hostname gives any clue
    const h = hostName.toLowerCase();
    let guessedType: 'mobile' | 'pc' | 'unknown' = 'mobile';
    let guessedVendor = 'عنوان خاص عشوائي (Private MAC)';

    if (h.includes('iphone') || h.includes('ipad') || h.includes('apple')) {
      guessedVendor = 'Apple (عنوان خاص)';
      guessedType = 'mobile';
    } else if (h.includes('galaxy') || h.includes('samsung')) {
      guessedVendor = 'Samsung (عنوان خاص)';
      guessedType = 'mobile';
    } else if (h.includes('xiaomi') || h.includes('redmi') || h.includes('poco')) {
      guessedVendor = 'Xiaomi (عنوان خاص)';
      guessedType = 'mobile';
    } else if (h.includes('pixel')) {
      guessedVendor = 'Google Pixel (عنوان خاص)';
      guessedType = 'mobile';
    } else if (h.includes('desktop') || h.includes('laptop') || h.includes('pc') || h.includes('win')) {
      guessedVendor = 'PC (عنوان خاص)';
      guessedType = 'pc';
    }

    return {
      vendor: guessedVendor,
      deviceType: guessedType,
      isRandomized: true,
      label: guessedVendor
    };
  }

  // Guess from hostname if MAC OUI is not in our offline compact dictionary
  const lowerHost = hostName.toLowerCase();
  if (lowerHost.includes('iphone') || lowerHost.includes('ipad') || lowerHost.includes('macbook') || lowerHost.includes('apple')) {
    return { vendor: 'Apple Inc.', deviceType: lowerHost.includes('macbook') ? 'pc' : 'mobile', isRandomized: false, label: 'Apple' };
  }
  if (lowerHost.includes('galaxy') || lowerHost.includes('samsung')) {
    return { vendor: 'Samsung Electronics', deviceType: lowerHost.includes('tv') ? 'tv' : 'mobile', isRandomized: false, label: 'Samsung' };
  }
  if (lowerHost.includes('huawei') || lowerHost.includes('honor')) {
    return { vendor: 'Huawei Technologies', deviceType: 'mobile', isRandomized: false, label: 'Huawei' };
  }
  if (lowerHost.includes('xiaomi') || lowerHost.includes('redmi') || lowerHost.includes('poco')) {
    return { vendor: 'Xiaomi', deviceType: 'mobile', isRandomized: false, label: 'Xiaomi' };
  }
  if (lowerHost.includes('playstation') || lowerHost.includes('ps5') || lowerHost.includes('ps4')) {
    return { vendor: 'Sony PlayStation', deviceType: 'console', isRandomized: false, label: 'PlayStation' };
  }
  if (lowerHost.includes('xbox')) {
    return { vendor: 'Microsoft Xbox', deviceType: 'console', isRandomized: false, label: 'Xbox' };
  }
  if (lowerHost.includes('tv') || lowerHost.includes('oled') || lowerHost.includes('bravia')) {
    return { vendor: 'تلفزيون ذكي', deviceType: 'tv', isRandomized: false, label: 'Smart TV' };
  }
  if (lowerHost.includes('pc') || lowerHost.includes('desktop') || lowerHost.includes('laptop') || lowerHost.includes('workstation')) {
    return { vendor: 'كمبيوتر / لابتوب', deviceType: 'pc', isRandomized: false, label: 'PC / Laptop' };
  }

  return {
    vendor: 'جهة غير معروفة',
    deviceType: 'unknown',
    isRandomized: false,
    label: 'جهاز شبكة'
  };
}

/**
 * Custom Device Names Management (persisted in LocalStorage)
 */
const CUSTOM_NAMES_KEY = 'hmanager_custom_device_names';

export function getCustomDeviceNames(): Record<string, string> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CUSTOM_NAMES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function getCustomDeviceName(mac: string): string {
  if (!mac) return '';
  const names = getCustomDeviceNames();
  return names[mac.toUpperCase()] || '';
}

export function setCustomDeviceName(mac: string, customName: string): void {
  if (!mac || typeof localStorage === 'undefined') return;
  try {
    const names = getCustomDeviceNames();
    const upperMac = mac.toUpperCase();
    if (customName.trim()) {
      names[upperMac] = customName.trim();
    } else {
      delete names[upperMac];
    }
    localStorage.setItem(CUSTOM_NAMES_KEY, JSON.stringify(names));
  } catch {
    // Ignore storage quota errors
  }
}
