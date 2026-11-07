import type {
  SignalInfo, DeviceInfo, TrafficStats, MonthlyTraffic,
  ConnectionStatus, PlmnInfo, ConnectedDevice,
  SmsMessage, SmsCount, UssdResult, LoginResult,
  WlanBandSettings, WlanSettings, WlanBasicSettings, WlanSecuritySettings,
  GuestWifiSettings, BlockedHost
} from './types';
import {
  getMockStatus, getMockSignal, getMockTraffic,
  getMockMonthly, getMockDeviceInfo, getMockConnectedDevices,
  getMockSmsList, getMockSmsCount, getMockWanIp, rotateMockWanIp,
  getMockWlanSettings, updateMockWlanBand, updateMockGuestWifi,
  getMockWlanBasicSettings, getMockWlanSecuritySettings,
  getMockBlockedDevices, mockBlockDevice, mockUnblockDevice,
  getMockNetMode, setMockNetMode, getMockAntennaState, setMockAntennaState
} from './mockData';
import { resolveMacVendor, getCustomDeviceName } from '../utils/macVendors';
import { calcQam, decodeUcs2OrText, decodeTowerCell, getArfcnDetails } from '../utils/bandInfo';

export type { LoginResult };

async function sha256(message: string): Promise<string> {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function base64Encode(str: string): string {
  try {
    return btoa(unescape(encodeURIComponent(str)));
  } catch {
    return btoa(str);
  }
}

function parseXml(xmlString: string): Document {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlString, 'text/xml');
    if (doc.querySelector('parsererror')) {
      // Fallback empty document if XML is malformed
      return new DOMParser().parseFromString('<response></response>', 'text/xml');
    }
    return doc;
  } catch {
    return new DOMParser().parseFromString('<response></response>', 'text/xml');
  }
}

function xmlFind(doc: Document | null | undefined, tag: string): string {
  if (!doc) return '';
  // Case-insensitive XML tag lookup for multi-generation Huawei firmware
  let el = doc.getElementsByTagName(tag)[0];
  if (!el) {
    el = doc.getElementsByTagName(tag.toLowerCase())[0];
  }
  if (!el) {
    el = doc.getElementsByTagName(tag.toUpperCase())[0];
  }
  return el?.textContent?.trim() || '';
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cleanCookie(rawCookie: string): string {
  if (!rawCookie) return '';
  return rawCookie
    .split(';')
    .map(p => p.trim())
    .filter(p => {
      const lower = p.toLowerCase();
      return p.length > 0 &&
        !lower.startsWith('path=') &&
        !lower.startsWith('domain=') &&
        !lower.startsWith('expires=') &&
        !lower.startsWith('max-age=') &&
        !lower.startsWith('samesite=') &&
        lower !== 'httponly' &&
        lower !== 'secure';
    })
    .join('; ');
}

function cleanToken(rawToken: string): string {
  if (!rawToken) return '';
  const trimmed = rawToken.trim();
  // Huawei's /api/webserver/token returns a 64-char string where the real token is .substr(32)
  if (trimmed.length >= 64) {
    return trimmed.substring(32);
  }
  return trimmed;
}

export class HuaweiAPI {
  private routerHost: string = '192.168.8.1';
  private session: string = typeof localStorage !== 'undefined' ? (localStorage.getItem('hmanager_session') || '') : '';
  private token: string = typeof localStorage !== 'undefined' ? (localStorage.getItem('hmanager_token') || '') : '';
  private tokenQueue: string[] = [];
  private passwordType: number = 0;
  private demoMode: boolean = true;
  private reloginPromise: Promise<boolean> | null = null;
  private savedUsername: string = '';
  private savedPassword: string = '';

  constructor(host: string = '192.168.8.1') {
    this.routerHost = host;
    if (this.token) {
      this.tokenQueue = [this.token];
    }
  }

  private resolveUrl(path: string): string {
    // When running inside native mobile container (Capacitor on Android/iOS)
    if (typeof window !== 'undefined' && ((window as any).Capacitor?.isNativePlatform?.() || window.location.protocol === 'file:')) {
      if (path.startsWith('/api')) {
        return `http://${this.routerHost}${path}`;
      }
    }
    return path;
  }

  setSession(s: string) {
    const cleaned = cleanCookie(s);
    this.session = cleaned;
    if (typeof localStorage !== 'undefined') {
      if (cleaned && !cleaned.includes('deleted')) {
        localStorage.setItem('hmanager_session', cleaned);
      } else {
        localStorage.removeItem('hmanager_session');
      }
    }
  }

  enqueueToken(t: string) {
    const cleaned = cleanToken(t);
    if (!cleaned) return;
    if (!this.tokenQueue.includes(cleaned)) {
      this.tokenQueue.push(cleaned);
    }
    this.token = cleaned;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('hmanager_token', cleaned);
    }
  }

  consumeToken(): string {
    if (this.tokenQueue.length > 0) {
      const next = this.tokenQueue.shift()!;
      this.token = next;
      return next;
    }
    return this.token;
  }

  setToken(t: string) {
    const cleaned = cleanToken(t);
    this.token = cleaned;
    this.tokenQueue = cleaned ? [cleaned] : [];
    if (typeof localStorage !== 'undefined') {
      if (this.token) {
        localStorage.setItem('hmanager_token', this.token);
      } else {
        localStorage.removeItem('hmanager_token');
      }
    }
  }

  setDemo(enabled: boolean) {
    this.demoMode = enabled;
  }

  isDemo(): boolean {
    return this.demoMode;
  }

  setRouterHost(host: string): void {
    this.routerHost = host;
  }

  getRouterHost(): string {
    return this.routerHost;
  }

  /**
   * Concurrency-safe silent auto-relogin.
   * If multiple requests trigger re-authentication at the same time,
   * they all await the single in-flight login promise rather than spamming the router.
   */
  async tryAutoRelogin(): Promise<boolean> {
    if (this.demoMode) return false;

    if (this.reloginPromise) {
      return await this.reloginPromise;
    }

    this.reloginPromise = (async () => {
      // 1. Check in-memory credentials first
      let user = this.savedUsername;
      let pass = this.savedPassword;

      // 2. Check localStorage credentials
      if (!pass && typeof localStorage !== 'undefined') {
        const remember = localStorage.getItem('hmanager_remember') === 'true';
        if (remember) {
          user = localStorage.getItem('hmanager_remember_user') || 'admin';
          pass = localStorage.getItem('hmanager_remember_pass') || localStorage.getItem('hmanager_classic_pass') || '';
        }
      }

      if (!pass) return false;

      try {
        const res = await this.login(user || 'admin', pass);
        return res.success;
      } catch {
        return false;
      } finally {
        this.reloginPromise = null;
      }
    })();

    return await this.reloginPromise;
  }

  private async get(path: string, retryOnAuth = true): Promise<Document> {
    const headers: Record<string, string> = {
      'x-router-host': this.routerHost,
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (this.session) {
      headers['x-router-cookie'] = this.session;
      headers['Cookie'] = this.session;
    }
    if (this.token) {
      headers['__RequestVerificationToken'] = this.token;
      headers['x-router-token'] = this.token;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4500);

    try {
      const res = await fetch(this.resolveUrl(path), {
        headers,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const setCookie = res.headers.get('x-router-set-cookie') || res.headers.get('set-cookie');
      // Only record cookie on explicit login or when no active session exists (protects logged-in session from guest cookies)
      if (setCookie && !setCookie.includes('deleted') && (path.includes('login') || !this.session)) {
        this.setSession(setCookie);
      }
      const newToken = res.headers.get('x-router-new-token') || res.headers.get('__RequestVerificationToken') || res.headers.get('__requestverificationtoken');
      if (newToken) this.enqueueToken(newToken);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const text = await res.text();
      const doc = parseXml(text);

      const errorCode = xmlFind(doc, 'code');
      // Handle session timeout / no permission during GET
      if (retryOnAuth && (errorCode === '100003' || errorCode === '125001')) {
        const relogged = await this.tryAutoRelogin();
        if (relogged) {
          return this.get(path, false);
        }
      }

      // Handle token expiration
      if (retryOnAuth && (errorCode === '125002' || errorCode === '125003')) {
        this.tokenQueue = [];
        await this.getToken();
        return this.get(path, false);
      }

      return doc;
    } catch (e) {
      clearTimeout(timeoutId);
      throw e;
    }
  }

  private async post(
    path: string,
    xmlBody: string,
    retryOnToken = true,
    retryOnAuth = true,
    contentType = 'application/xml; charset=UTF-8'
  ): Promise<Document> {
    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'x-router-host': this.routerHost,
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (this.session) {
      headers['x-router-cookie'] = this.session;
      headers['Cookie'] = this.session;
    }
    const tokenToSend = this.consumeToken();
    if (tokenToSend) {
      headers['__RequestVerificationToken'] = tokenToSend;
      headers['x-router-token'] = tokenToSend;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch(this.resolveUrl(path), {
        method: 'POST',
        headers,
        body: xmlBody,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const setCookie = res.headers.get('x-router-set-cookie') || res.headers.get('set-cookie');
      if (setCookie && !setCookie.includes('deleted') && (path.includes('login') || !this.session)) {
        this.setSession(setCookie);
      }
      const newToken = res.headers.get('x-router-new-token') || res.headers.get('__RequestVerificationToken') || res.headers.get('__requestverificationtoken');
      if (newToken) this.enqueueToken(newToken);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const text = await res.text();
      const doc = parseXml(text);
      const content = doc.documentElement?.textContent || '';
      const errorCode = xmlFind(doc, 'code');

      // Safe Token Refresh: If CSRF token expired (125002, 125003)
      if (retryOnToken && (errorCode === '125002' || errorCode === '125003' || content.includes('125002') || content.includes('125003'))) {
        this.tokenQueue = [];
        await this.getToken();
        return this.post(path, xmlBody, false, retryOnAuth, contentType);
      }

      // Safe Session Refresh: If authentication dropped (100003, 125001)
      if (retryOnAuth && (errorCode === '100003' || errorCode === '125001' || content.includes('100003') || content.includes('125001'))) {
        const relogged = await this.tryAutoRelogin();
        if (relogged) {
          await this.getToken();
          return this.post(path, xmlBody, retryOnToken, false, contentType);
        }
      }

      return doc;
    } catch (e) {
      clearTimeout(timeoutId);
      throw e;
    }
  }

  // --- المصادقة وجلسة الدخول ---

  async checkLoginState(): Promise<{ state: number; passwordType: number; username?: string }> {
    if (this.demoMode) return { state: 0, passwordType: 4, username: 'admin' };
    try {
      const doc = await this.get('/api/user/state-login', false);
      const stateStr = xmlFind(doc, 'State');
      const state = stateStr ? parseInt(stateStr) : -1;
      const pt = xmlFind(doc, 'password_type');
      const username = xmlFind(doc, 'Username') || 'admin';
      this.passwordType = pt ? parseInt(pt) : 0;

      if (state !== 0) {
        const relogged = await this.tryAutoRelogin();
        if (relogged) {
          return { state: 0, passwordType: this.passwordType, username: this.savedUsername || username };
        }
      }
      return { state, passwordType: this.passwordType, username };
    } catch {
      return { state: -1, passwordType: 0 };
    }
  }

  async getSessionToken(): Promise<{ session: string; token: string }> {
    if (this.demoMode) return { session: 'SessionID=demo', token: 'demo-token-123' };
    try {
      const doc = await this.get('/api/webserver/SesTokInfo', false);
      const ses = xmlFind(doc, 'SesInfo');
      const tok = xmlFind(doc, 'TokInfo');
      if (ses) this.setSession(ses);
      if (tok) this.setToken(tok);
      return { session: this.session, token: this.token };
    } catch {
      return { session: '', token: '' };
    }
  }

  async getToken(): Promise<string> {
    if (this.demoMode) return 'demo-token-123';

    // 1. Check if we already have a valid queued token
    if (this.tokenQueue.length > 0) {
      return this.tokenQueue[0];
    }

    // 2. Query /api/webserver/token with Huawei's standard substr(32) sanitize
    try {
      const doc = await this.get('/api/webserver/token', false);
      const t = xmlFind(doc, 'token');
      if (t) {
        const clean = cleanToken(t);
        this.enqueueToken(clean);
        return clean;
      }
    } catch {
      // /api/webserver/token endpoint not supported on this firmware
    }

    // 3. Fallback: Query /api/webserver/SesTokInfo (strictly preserve active logged-in session)
    try {
      const doc2 = await this.get('/api/webserver/SesTokInfo', false);
      const tok = xmlFind(doc2, 'TokInfo') || xmlFind(doc2, 'tokinfo');
      const ses = xmlFind(doc2, 'SesInfo') || xmlFind(doc2, 'sesinfo');
      if (!this.session && ses) {
        this.setSession(ses);
      }
      if (tok) {
        const clean = cleanToken(tok);
        this.enqueueToken(clean);
        return clean;
      }
    } catch {
      // SesTokInfo fallback
    }

    return this.token;
  }

  async login(username: string = 'admin', password: string = ''): Promise<LoginResult> {
    if (this.demoMode) {
      this.savedUsername = username;
      this.savedPassword = password;
      return { success: true, message: 'تم تسجيل الدخول بنجاح (وضع التجربة)' };
    }
    try {
      // 1. Obtain fresh session & token directly from router
      await this.getSessionToken();
      if (!this.token) {
        await this.getToken();
      }

      // 2. Query password_type from state-login
      let pType = 4;
      try {
        const stateDoc = await this.get('/api/user/state-login', false);
        const pt = xmlFind(stateDoc, 'password_type');
        if (pt) pType = parseInt(pt) || 4;
      } catch {
        pType = 4;
      }
      this.passwordType = pType;

      let xml: string;
      if (pType === 4) {
        const hash1 = await sha256(password);
        const b64Hash1 = base64Encode(hash1);
        const hash2 = await sha256(username + b64Hash1 + this.token);
        const finalHash = base64Encode(hash2);
        xml = `<?xml version="1.0" encoding="UTF-8"?><request><Username>${username}</Username><Password>${finalHash}</Password><password_type>4</password_type></request>`;
      } else {
        xml = `<?xml version="1.0" encoding="UTF-8"?><request><Username>${username}</Username><Password>${base64Encode(password)}</Password></request>`;
      }

      const doc = await this.post('/api/user/login', xml, false, false);
      const content = doc.documentElement?.textContent || '';
      const code = xmlFind(doc, 'code');

      if (content === 'OK' || content.includes('OK') || xmlFind(doc, 'response') === 'OK') {
        this.savedUsername = username;
        this.savedPassword = password;
        try { await this.getToken(); } catch { /* ignore */ }
        return { success: true, message: 'تم تسجيل الدخول إلى الراوتر بنجاح' };
      }

      // Fallback for older routers (type 0) if type 4 returns error 125002 / 100002 / 108006
      if (pType === 4 && (content.includes('125002') || content.includes('100002') || content.includes('108006'))) {
        const xmlFallback = `<?xml version="1.0" encoding="UTF-8"?><request><Username>${username}</Username><Password>${base64Encode(password)}</Password></request>`;
        try {
          const docFallback = await this.post('/api/user/login', xmlFallback, false, false);
          const contentFallback = docFallback.documentElement?.textContent || '';
          if (contentFallback === 'OK' || contentFallback.includes('OK') || xmlFind(docFallback, 'response') === 'OK') {
            this.savedUsername = username;
            this.savedPassword = password;
            try { await this.getToken(); } catch { /* ignore */ }
            return { success: true, message: 'تم تسجيل الدخول بنجاح (نمط التوافق)' };
          }
        } catch { /* ignore fallback */ }
      }

      if (content.includes('108006') || code === '108006') {
        return { success: false, message: 'اسم المستخدم أو كلمة المرور غير صحيحة (رمز: 108006)', code: '108006' };
      }
      if (content.includes('108007') || code === '108007') {
        return { success: false, message: 'تم تجاوز الحد المسموح للمحاولات. يرجى الانتظار دقيقتين (رمز: 108007)', code: '108007' };
      }
      if (content.includes('108003') || code === '108003') {
        return { success: false, message: 'يوجد مستخدم آخر مسجل دخوله حالياً في الراوتر (رمز: 108003)', code: '108003' };
      }
      if (content.includes('100003') || code === '100003') {
        return { success: false, message: 'انتهت صلاحية الجلسة أو لا توجد صلاحيات كافية (رمز: 100003)', code: '100003' };
      }

      return { success: false, message: `فشل الدخول (رمز: ${code || content || 'غير معروف'})`, code };
    } catch (e: any) {
      return { success: false, message: `تعذر الاتصال بالراوتر: ${e.message || 'Timeout'}` };
    }
  }

  async logout(): Promise<boolean> {
    this.savedUsername = '';
    this.savedPassword = '';
    if (this.demoMode) {
      this.setSession('');
      this.setToken('');
      return true;
    }
    try {
      const xml = '<?xml version="1.0" encoding="UTF-8"?><request><Logout>1</Logout></request>';
      await this.post('/api/user/logout', xml, false, false);
    } catch { /* ignore */ }
    this.setSession('');
    this.setToken('');
    return true;
  }

  // --- معلومات الإشارة والترددات والدمج ---

  async getSignal(): Promise<SignalInfo> {
    if (this.demoMode) return getMockSignal();

    const doc = await this.get('/api/device/signal');
    const errorCode = xmlFind(doc, 'code');

    if (errorCode === '100003' || errorCode === '125001') {
      const relogged = await this.tryAutoRelogin();
      if (relogged) {
        return this.getSignal();
      }
      const err = new Error('AUTH_REQUIRED');
      (err as any).code = errorCode;
      throw err;
    }

    const plmn = xmlFind(doc, 'plmn');
    const cellId = xmlFind(doc, 'cell_id');
    const pciRaw = xmlFind(doc, 'pci') || xmlFind(doc, 'sc') || xmlFind(doc, 'pcell_pci');
    const tacRaw = xmlFind(doc, 'tac') || xmlFind(doc, 'lac');
    const tower = decodeTowerCell(cellId, pciRaw, tacRaw, plmn);

    // Advanced Modulation & Coding Scheme (MCS / QAM / TBS)
    const dlmcsRaw = xmlFind(doc, 'dl_mcs');
    let dlmcs0 = '';
    let dlmcs1 = '';
    if (dlmcsRaw) {
      const code0Match = dlmcsRaw.match(/(?:Code0|Carrier\d+Code0):(\d+)/i);
      const code1Match = dlmcsRaw.match(/(?:Code1|Carrier\d+Code1):(\d+)/i);
      if (code0Match) dlmcs0 = code0Match[1];
      if (code1Match) dlmcs1 = code1Match[1];
      if (!dlmcs0 && /^\d+$/.test(dlmcsRaw.trim())) {
        dlmcs0 = dlmcsRaw.trim();
      }
    }

    const ulmcsRaw = xmlFind(doc, 'ul_mcs').replace(/^[^\d-]*/, '').replace(/[^\d].*$/, '').trim();
    const cqi0 = xmlFind(doc, 'cqi0').replace('32639', '').trim();
    const cqi1 = xmlFind(doc, 'cqi1').replace('32639', '').trim();

    const qamInfo0 = calcQam(dlmcs0);
    const qamInfo1 = calcQam(dlmcs1);
    const qamUl = calcQam(ulmcsRaw);

    const dlFreqRaw = parseInt(xmlFind(doc, 'dlfrequency').replace('kHz', '')) || 0;
    const ulFreqRaw = parseInt(xmlFind(doc, 'ulfrequency').replace('kHz', '')) || 0;
    let dlFreqMhz = dlFreqRaw > 0 ? `${Math.floor(dlFreqRaw / 1000)} MHz` : '';
    let ulFreqMhz = ulFreqRaw > 0 ? `${Math.floor(ulFreqRaw / 1000)} MHz` : '';

    const earfcn = xmlFind(doc, 'earfcn') || xmlFind(doc, 'arfcn');
    let band = xmlFind(doc, 'band');
    if (earfcn) {
      const earfcnNum = parseInt(earfcn.replace('DL:', '').trim());
      if (!isNaN(earfcnNum)) {
        const arfcnInfo = getArfcnDetails(earfcnNum);
        if (arfcnInfo) {
          if (!band || band === '0') band = arfcnInfo.band;
          if (!dlFreqMhz) dlFreqMhz = `${arfcnInfo.dlFreqMhz} MHz`;
          if (!ulFreqMhz && arfcnInfo.ulFreqMhz) ulFreqMhz = `${arfcnInfo.ulFreqMhz} MHz`;
        }
      }
    }

    // 5G NR Metrics
    const nrEarfcn = xmlFind(doc, 'nrearfcn') || xmlFind(doc, 'nr_earfcn');
    let nrBand = xmlFind(doc, 'nrband') || xmlFind(doc, 'nr_band');
    if (nrEarfcn) {
      const nrNum = parseInt(nrEarfcn.replace('DL:', '').trim());
      if (!isNaN(nrNum)) {
        const nrInfo = getArfcnDetails(nrNum);
        if (nrInfo) {
          if (!nrBand) nrBand = nrInfo.band;
          if (!dlFreqMhz) dlFreqMhz = `${nrInfo.dlFreqMhz} MHz (5G)`;
        }
      }
    }

    const nrRsrpRaw = (xmlFind(doc, 'nrrsrp') || xmlFind(doc, 'nr_rsrp')).replace('dBm', '').replace(/[<>=]/g, '').trim();
    const nrRsrqRaw = (xmlFind(doc, 'nrrsrq') || xmlFind(doc, 'nr_rsrq')).replace('dB', '').replace(/[<>=]/g, '').trim();
    const nrSinrRaw = (xmlFind(doc, 'nrsinr') || xmlFind(doc, 'nr_sinr')).replace('dB', '').replace(/[<>=]/g, '').trim();
    const nrTxPower = xmlFind(doc, 'nrtxpower') || xmlFind(doc, 'nr_txpower');

    // Parse transmit power safely
    const rawTx = xmlFind(doc, 'txpower');
    const txMatch = rawTx.match(/(-?\d+)/);
    const txpower = txMatch ? parseInt(txMatch[1]) : 0;
    const txDetail = rawTx
      .replace('PPusch:', 'Pusch: ')
      .replace('PPucch:', 'Pucch: ')
      .replace('PSrs:', 'Srs: ')
      .replace('PPrach:', 'Prach: ');

    const nrRsrp = nrRsrpRaw ? parseInt(nrRsrpRaw) : undefined;
    const nrRsrq = nrRsrqRaw ? parseInt(nrRsrqRaw) : undefined;
    const nrSinr = nrSinrRaw ? parseInt(nrSinrRaw) : undefined;

    // Detect network generation
    let netType: '2G' | '3G' | '4G' | '4G+' | '5G' | '' = '';
    if (nrRsrp !== undefined && !isNaN(nrRsrp)) {
      netType = '5G';
    } else if (dlmcs1 || qamInfo1.qam !== '-') {
      netType = '4G+';
    } else if (band || earfcn) {
      netType = '4G';
    } else if (xmlFind(doc, 'rscp') || xmlFind(doc, 'ecio')) {
      netType = '3G';
    }

    return {
      rssi: parseInt(xmlFind(doc, 'rssi').replace('dBm', '').replace(/[<>=]/g, '')) || 0,
      rsrp: parseInt(xmlFind(doc, 'rsrp').replace('dBm', '').replace(/[<>=]/g, '')) || 0,
      rsrq: parseInt(xmlFind(doc, 'rsrq').replace('dB', '').replace(/[<>=]/g, '')) || 0,
      sinr: parseInt(xmlFind(doc, 'sinr').replace('dB', '').replace(/[<>=]/g, '')) || 0,
      rscp: parseInt(xmlFind(doc, 'rscp').replace('dBm', '').replace(/[<>=]/g, '')) || 0,
      ecio: parseInt(xmlFind(doc, 'ecio').replace('dB', '').replace(/[<>=]/g, '')) || 0,
      txpower,
      cellId,
      pci: pciRaw,
      lac: xmlFind(doc, 'lac') || xmlFind(doc, 'tac'),
      tac: xmlFind(doc, 'tac') || xmlFind(doc, 'lac'),
      enodebId: tower.enodebId > 0 ? String(tower.enodebId) : '',
      shortCellId: tower.sectorId >= 0 && tower.eci > 0 ? String(tower.sectorId) : '',
      plmn,
      band,
      dlBandwidth: xmlFind(doc, 'dlbandwidth'),
      ulBandwidth: xmlFind(doc, 'ulbandwidth'),
      networkType: netType,
      arfcn: earfcn,
      dlMcs0: dlmcs0,
      dlMcs1: dlmcs1,
      ulMcs: ulmcsRaw,
      qam0: qamInfo0.qam,
      qam1: qamInfo1.qam,
      cqi0,
      cqi1,
      dlTbs0: qamInfo0.tbs,
      dlTbs1: qamInfo1.tbs,
      ulTbs: qamUl.tbs,
      txPowerDetail: txDetail,
      dlFreqMhz,
      ulFreqMhz,
      nrRsrp: isNaN(nrRsrp as number) ? undefined : nrRsrp,
      nrRsrq: isNaN(nrRsrq as number) ? undefined : nrRsrq,
      nrSinr: isNaN(nrSinr as number) ? undefined : nrSinr,
      nrTxPower,
      nrBand,
      nrEarfcn,
      nrDlBw: xmlFind(doc, 'nrdlbandwidth') || xmlFind(doc, 'nr_dlbandwidth'),
      nrUlBw: xmlFind(doc, 'nrulbandwidth') || xmlFind(doc, 'nr_ulbandwidth'),
      antennaStatus: xmlFind(doc, 'antennastatus') || xmlFind(doc, 'antenna_status'),
    };
  }

  // --- معلومات الجهاز ووقت التشغيل ---

  async getDeviceInfo(): Promise<DeviceInfo> {
    if (this.demoMode) return getMockDeviceInfo();
    try {
      const [infoDoc, bootDoc] = await Promise.all([
        this.get('/api/device/information').catch(() => null),
        this.get('/api/device/boot_time').catch(() => null),
      ]);
      let bootTime = '';
      if (bootDoc) {
        const bt = xmlFind(bootDoc, 'boot_time');
        if (bt) {
          bootTime = bt.replace('[', '').replace(']:[', ':').replace(']:[', ':').replace(']', '');
        }
      }
      const doc = infoDoc || parseXml('<response></response>');
      return {
        deviceName: xmlFind(doc, 'DeviceName') || xmlFind(doc, 'ProductFamily') || 'Huawei Router',
        imei: xmlFind(doc, 'Imei'),
        imsi: xmlFind(doc, 'Imsi'),
        iccid: xmlFind(doc, 'Iccid'),
        serialNumber: xmlFind(doc, 'SerialNumber'),
        hardwareVersion: xmlFind(doc, 'HardwareVersion'),
        softwareVersion: xmlFind(doc, 'SoftwareVersion'),
        webUIVersion: xmlFind(doc, 'WebUIVersion'),
        macAddress1: xmlFind(doc, 'MacAddress1'),
        macAddress2: xmlFind(doc, 'MacAddress2'),
        wifiMac0: xmlFind(doc, 'WifiMac0') || xmlFind(doc, 'WifiMacAddress0'),
        wifiMac1: xmlFind(doc, 'WifiMac1') || xmlFind(doc, 'WifiMacAddress1'),
        supportMode: xmlFind(doc, 'supportmode'),
        productFamily: xmlFind(doc, 'ProductFamily'),
        classify: xmlFind(doc, 'Classify'),
        bootTime,
        wanIpAddress: xmlFind(doc, 'WanIPAddress') || xmlFind(doc, 'SecondWanIPAddress'),
        primaryDns: xmlFind(doc, 'PrimaryDns'),
        secondaryDns: xmlFind(doc, 'SecondaryDns'),
      };
    } catch {
      return getMockDeviceInfo();
    }
  }

  // --- حالة الاتصال والشبكة ---

  async getStatus(): Promise<ConnectionStatus> {
    if (this.demoMode) return getMockStatus();
    try {
      const doc = await this.get('/api/monitoring/status');
      return {
        connectionStatus: parseInt(xmlFind(doc, 'ConnectionStatus')) || 0,
        signalStrength: parseInt(xmlFind(doc, 'SignalIcon')) || 0,
        currentNetworkType: parseInt(xmlFind(doc, 'CurrentNetworkType')) || 0,
        roamingStatus: parseInt(xmlFind(doc, 'RoamingStatus')) || 0,
        simStatus: parseInt(xmlFind(doc, 'SimStatus')) || 0,
        wifiStatus: parseInt(xmlFind(doc, 'WifiStatus')) || 0,
        currentWifiUser: parseInt(xmlFind(doc, 'CurrentWifiUser')) || 0,
        totalWifiUser: parseInt(xmlFind(doc, 'TotalWifiUser')) || 0,
        batteryStatus: xmlFind(doc, 'BatteryStatus'),
        batteryLevel: xmlFind(doc, 'BatteryLevel'),
        batteryPercent: xmlFind(doc, 'BatteryPercent'),
      };
    } catch {
      return getMockStatus();
    }
  }

  // --- إحصائيات البيانات ---

  async getTrafficStats(): Promise<TrafficStats> {
    if (this.demoMode) return getMockTraffic();
    try {
      const doc = await this.get('/api/monitoring/traffic-statistics');
      return {
        currentDownloadRate: parseInt(xmlFind(doc, 'CurrentDownloadRate')) || 0,
        currentUploadRate: parseInt(xmlFind(doc, 'CurrentUploadRate')) || 0,
        currentDownload: parseInt(xmlFind(doc, 'CurrentDownload')) || 0,
        currentUpload: parseInt(xmlFind(doc, 'CurrentUpload')) || 0,
        totalDownload: parseInt(xmlFind(doc, 'TotalDownload')) || 0,
        totalUpload: parseInt(xmlFind(doc, 'TotalUpload')) || 0,
        currentConnectTime: parseInt(xmlFind(doc, 'CurrentConnectTime')) || 0,
        totalConnectTime: parseInt(xmlFind(doc, 'TotalConnectTime')) || 0,
      };
    } catch {
      return getMockTraffic();
    }
  }

  async getMonthlyStats(): Promise<MonthlyTraffic> {
    if (this.demoMode) return getMockMonthly();
    try {
      const doc = await this.get('/api/monitoring/month_statistics');
      return {
        currentMonthDownload: parseInt(xmlFind(doc, 'CurrentMonthDownload')) || 0,
        currentMonthUpload: parseInt(xmlFind(doc, 'CurrentMonthUpload')) || 0,
        monthDuration: parseInt(xmlFind(doc, 'MonthDuration')) || 0,
        monthLastClearTime: xmlFind(doc, 'MonthLastClearTime'),
        currentDayUsed: parseInt(xmlFind(doc, 'CurrentDayUsed')) || 0,
        currentDayDuration: parseInt(xmlFind(doc, 'CurrentDayDuration')) || 0,
      };
    } catch {
      return getMockMonthly();
    }
  }

  async clearTraffic(): Promise<boolean> {
    if (this.demoMode) return true;
    try {
      const xml = '<?xml version="1.0" encoding="UTF-8"?><request><ClearTraffic>1</ClearTraffic></request>';
      const doc = await this.post('/api/monitoring/clear-traffic', xml);
      const res = doc.documentElement?.textContent || '';
      return res === 'OK' || res.includes('OK') || xmlFind(doc, 'response') === 'OK';
    } catch {
      return false;
    }
  }

  // --- التحكم بالتردد والشبكة ---

  async getCurrentPlmn(): Promise<PlmnInfo> {
    if (this.demoMode) return { state: '0', fullName: 'STC', shortName: 'STC', numeric: '42001', rat: '7' };
    try {
      const doc = await this.get('/api/net/current-plmn');
      return {
        state: xmlFind(doc, 'State'),
        fullName: xmlFind(doc, 'FullName'),
        shortName: xmlFind(doc, 'ShortName'),
        numeric: xmlFind(doc, 'Numeric'),
        rat: xmlFind(doc, 'Rat'),
      };
    } catch {
      return { state: '0', fullName: '', shortName: '', numeric: '', rat: '' };
    }
  }

  async getNetMode(): Promise<{ networkMode: string; networkBand: string; lteBand: string; networkOption?: string }> {
    if (this.demoMode) return getMockNetMode();
    try {
      const doc = await this.get('/api/net/net-mode');
      return {
        networkMode: xmlFind(doc, 'NetworkMode'),
        networkBand: xmlFind(doc, 'NetworkBand'),
        lteBand: xmlFind(doc, 'LTEBand'),
        networkOption: xmlFind(doc, 'networkOption'),
      };
    } catch {
      return { networkMode: '03', networkBand: '3FFFFFFF', lteBand: '' };
    }
  }

  async setNetMode(networkMode: string, networkBand: string, lteBand: string, networkOption?: string, primaryBand?: string): Promise<boolean> {
    if (this.demoMode) {
      setMockNetMode(networkMode, networkBand, lteBand, networkOption, primaryBand);
      return true;
    }
    try {
      await this.getToken();
      const bandMask = networkBand || '3FFFFFFF';
      let xml = `<?xml version="1.0" encoding="UTF-8"?><request><NetworkMode>${networkMode}</NetworkMode><NetworkBand>${bandMask}</NetworkBand><LTEBand>${lteBand}</LTEBand>`;
      if (networkOption !== undefined && networkOption !== '') {
        xml += `<networkOption>${networkOption}</networkOption>`;
      }
      xml += `</request>`;

      const doc = await this.post('/api/net/net-mode', xml);
      const content = doc.documentElement?.textContent || '';
      return content === 'OK' || content.includes('OK') || xmlFind(doc, 'response') === 'OK';
    } catch {
      return false;
    }
  }

  async getSupportedBands(): Promise<{ supported4gHex: string; supported4gBands: string[]; access: string }> {
    if (this.demoMode) {
      return {
        supported4gHex: '20000800005',
        supported4gBands: ['B1', 'B3', 'B7', 'B8', 'B28', 'B40'],
        access: '010203',
      };
    }
    try {
      const doc = await this.get('/api/net/net-mode-list');
      const access = xmlFind(doc, 'Access');
      let lteVal = '';
      const lteBandNode = doc.getElementsByTagName('LTEBand')[0];
      if (lteBandNode) {
        lteVal = lteBandNode.getElementsByTagName('Value')[0]?.textContent || '';
      }
      if (!lteVal) {
        lteVal = xmlFind(doc, 'Value');
      }
      const supportedList: string[] = [];
      if (lteVal) {
        try {
          const val = BigInt('0x' + lteVal.replace(/^0x/i, ''));
          for (let x = 0; x < 90; x++) {
            const bit = BigInt(1) << BigInt(x);
            if ((val & bit) !== BigInt(0)) {
              supportedList.push(`B${x + 1}`);
            }
          }
        } catch { /* ignore */ }
      }
      return {
        supported4gHex: lteVal,
        supported4gBands: supportedList,
        access,
      };
    } catch {
      return { supported4gHex: '', supported4gBands: [], access: '' };
    }
  }

  async applyCarrierAggregation(
    primaryBandNum: number | null,
    allCombinedHex: string,
    mode: string = '03',
    netOption?: string,
    onProgress?: (stage: number, msg: string) => void
  ): Promise<boolean> {
    if (this.demoMode) {
      if (primaryBandNum && onProgress) {
        onProgress(1, `المرحلة 1/3: جاري الربط على التردد الأساسي (B${primaryBandNum} PCC)...`);
        await new Promise(r => setTimeout(r, 900));
        onProgress(2, 'المرحلة 2/3: جاري تفعيل قناع دمج الترددات الكامل (+4G CA)...');
        await new Promise(r => setTimeout(r, 900));
        onProgress(3, 'المرحلة 3/3: التحقق والتأكد من استقرار الترددات مع البرج...');
        await new Promise(r => setTimeout(r, 800));
      } else if (onProgress) {
        onProgress(1, 'المرحلة 1/2: جاري تطبيق قناع الترددات على المودم...');
        await new Promise(r => setTimeout(r, 900));
        onProgress(2, 'المرحلة 2/2: التحقق والتأكد من قبول الراوتر للترددات...');
        await new Promise(r => setTimeout(r, 800));
      }
      setMockNetMode(mode, '3FFFFFFF', allCombinedHex, netOption, primaryBandNum ? String(primaryBandNum) : undefined);
      return true;
    }
    try {
      const netBand = '3FFFFFFF';

      // المرحلة الأولى: تثبيت التردد الأساسي Primary Component Carrier (PCC)
      if (primaryBandNum && primaryBandNum > 0) {
        onProgress?.(1, `المرحلة 1/3: جاري تثبيت التردد الأساسي (B${primaryBandNum} PCC)...`);
        const primaryBit = BigInt(1) << BigInt(primaryBandNum - 1);
        const primaryHex = primaryBit.toString(16).toUpperCase();
        await this.setNetMode(mode, netBand, primaryHex, netOption, String(primaryBandNum));
        await new Promise(r => setTimeout(r, 1600));
      }

      // المرحلة الثانية: تطبيق قناع الترددات المدمجة الكامل لتنشيط Secondary Component Carrier (SCC)
      onProgress?.(2, 'المرحلة 2/3: جاري تفعيل وتثبيت قناع الدمج (+4G / LTE-A)...');
      const success = await this.setNetMode(mode, netBand, allCombinedHex, netOption, primaryBandNum ? String(primaryBandNum) : undefined);

      // المرحلة الثالثة: انتظار استقرار مودم الراوتر والتحقق من النتيجة
      if (success) {
        onProgress?.(3, 'المرحلة 3/3: جاري التحقق من استجابة البرج وقراءة التردد...');
        await new Promise(r => setTimeout(r, 2000));
      }
      return success;
    } catch {
      return false;
    }
  }

  // --- إدارة شبكات الواي فاي (Wi-Fi 2.4GHz / 5GHz / Guest) ---

  async getWlanBasicSettings(): Promise<WlanBasicSettings> {
    if (this.demoMode) return getMockWlanBasicSettings();
    try {
      const doc = await this.get('/api/wlan/basic-settings');
      return {
        ssid: xmlFind(doc, 'WifiSsid') || xmlFind(doc, 'Ssid') || 'HUAWEI-WIFI',
        wifiEnable: xmlFind(doc, 'WifiEnable') === '1' || xmlFind(doc, 'WifiStatus') === '1',
        wifiHide: xmlFind(doc, 'WifiHide') === '1',
        wifiChannel: xmlFind(doc, 'WifiChannel') || '0',
        wifiAutoChannel: xmlFind(doc, 'WifiAutoChannel') === '1' || xmlFind(doc, 'WifiChannel') === '0',
        wifiBandwidth: xmlFind(doc, 'WifiBandwidth') || '20/40',
        wifiMode: xmlFind(doc, 'WifiMode') || 'b/g/n',
        wifiTxPwr: xmlFind(doc, 'WifiTxPwr') || '100',
        wifiIsolated: xmlFind(doc, 'WifiIsolated') === '1',
      };
    } catch {
      return getMockWlanBasicSettings();
    }
  }

  async setWlanBasicSettings(params: Partial<WlanBasicSettings>): Promise<boolean> {
    if (this.demoMode) {
      updateMockWlanBand(0, {
        ssid: params.ssid,
        enabled: params.wifiEnable,
        hideSsid: params.wifiHide,
        channel: params.wifiChannel,
        autoChannel: params.wifiAutoChannel,
        bandwidth: params.wifiBandwidth,
        wifiMode: params.wifiMode,
        txPower: params.wifiTxPwr,
        isolated: params.wifiIsolated,
      });
      return true;
    }
    try {
      await this.getToken();
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<request>
  <WifiSsid>${escapeXml(params.ssid ?? '')}</WifiSsid>
  <WifiEnable>${params.wifiEnable ? '1' : '0'}</WifiEnable>
  <WifiHide>${params.wifiHide ? '1' : '0'}</WifiHide>
  <WifiRestart>0</WifiRestart>
  <WifiChannel>${params.wifiChannel ?? '0'}</WifiChannel>
  <WifiAutoChannel>${params.wifiAutoChannel ? '1' : '0'}</WifiAutoChannel>
  <WifiBandwidth>${params.wifiBandwidth ?? '20/40'}</WifiBandwidth>
  <WifiMode>${params.wifiMode ?? 'b/g/n'}</WifiMode>
  <WifiTxPwr>${params.wifiTxPwr ?? '100'}</WifiTxPwr>
  <WifiIsolated>${params.wifiIsolated ? '1' : '0'}</WifiIsolated>
</request>`;
      const doc = await this.post('/api/wlan/basic-settings', xml);
      const res = doc.documentElement?.textContent || '';
      return res === 'OK' || res.includes('OK') || xmlFind(doc, 'response') === 'OK';
    } catch {
      return false;
    }
  }

  async getWlanSecuritySettings(): Promise<WlanSecuritySettings> {
    if (this.demoMode) return getMockWlanSecuritySettings();
    try {
      const doc = await this.get('/api/wlan/security-settings');
      return {
        authMode: xmlFind(doc, 'WifiAuthmode') || 'WPA2-PSK',
        wpaEncryptionModes: xmlFind(doc, 'WifiWpaencryptionmodes') || 'AES',
        basicEncryptionModes: xmlFind(doc, 'WifiBasicencryptionmodes') || 'NONE',
        wpaPsk: xmlFind(doc, 'WifiWpaPsk') || '',
      };
    } catch {
      return getMockWlanSecuritySettings();
    }
  }

  async setWlanSecuritySettings(
    wpaPsk: string,
    authMode: string = 'WPA2-PSK',
    wpaEncryption: string = 'AES'
  ): Promise<boolean> {
    if (this.demoMode) {
      updateMockWlanBand(0, { wpaPsk, authMode, wpaEncryption });
      return true;
    }
    try {
      await this.getToken();
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<request>
  <WifiAuthmode>${authMode}</WifiAuthmode>
  <WifiBasicencryptionmodes>NONE</WifiBasicencryptionmodes>
  <WifiWpaencryptionmodes>${wpaEncryption}</WifiWpaencryptionmodes>
  <WifiWpaPsk>${escapeXml(wpaPsk)}</WifiWpaPsk>
  <WifiWepKeyIndex>1</WifiWepKeyIndex>
</request>`;
      const doc = await this.post('/api/wlan/security-settings', xml);
      const res = doc.documentElement?.textContent || '';
      return res === 'OK' || res.includes('OK') || xmlFind(doc, 'response') === 'OK';
    } catch {
      return false;
    }
  }

  /**
   * Unified Dual-Band Wi-Fi (2.4GHz + 5GHz) & Guest Network Settings
   */
  async getWlanSettings(): Promise<WlanSettings> {
    if (this.demoMode) return getMockWlanSettings();

    // Default structure
    const fallback = getMockWlanSettings();
    const result: WlanSettings = {
      wifi24: { ...fallback.wifi24 },
      wifi5: { ...fallback.wifi5 },
      guestWifi: fallback.guestWifi ? { ...fallback.guestWifi } : undefined,
    };

    try {
      // 1. Try multi-basic-settings for dual band Huawei routers
      let multiBasicDoc: Document | null = null;
      let multiSecDoc: Document | null = null;

      try {
        multiBasicDoc = await this.get('/api/wlan/multi-basic-settings');
      } catch { /* multi-basic not supported on single band firmware */ }

      try {
        multiSecDoc = await this.get('/api/wlan/multi-security-settings');
      } catch { /* ignore */ }

      if (multiBasicDoc && multiBasicDoc.getElementsByTagName('Ssid').length > 0) {
        const ssidNodes = multiBasicDoc.getElementsByTagName('Ssid');
        for (let i = 0; i < ssidNodes.length; i++) {
          const node = ssidNodes[i];
          const idx = parseInt(xmlFind(node as any, 'Index') || `${i}`, 10);
          const freq = xmlFind(node as any, 'WifiFrequency');
          const is5G = idx === 1 || freq.includes('5') || xmlFind(node as any, 'Ssid').includes('5G');
          const target = is5G ? result.wifi5 : result.wifi24;

          target.ssid = xmlFind(node as any, 'Ssid') || xmlFind(node as any, 'WifiSsid') || target.ssid;
          target.enabled = xmlFind(node as any, 'WifiEnable') === '1' || xmlFind(node as any, 'WifiStatus') === '1';
          target.hideSsid = xmlFind(node as any, 'WifiHide') === '1';
          target.channel = xmlFind(node as any, 'WifiChannel') || '0';
          target.autoChannel = target.channel === '0' || xmlFind(node as any, 'WifiAutoChannel') === '1';
          target.bandwidth = xmlFind(node as any, 'WifiBandwidth') || target.bandwidth;
          target.wifiMode = xmlFind(node as any, 'WifiMode') || target.wifiMode;
          target.txPower = xmlFind(node as any, 'WifiTxPwr') || '100';
          target.isolated = xmlFind(node as any, 'WifiIsolated') === '1';
        }

        // Parse security for multi-ssids
        if (multiSecDoc && multiSecDoc.getElementsByTagName('Ssid').length > 0) {
          const secNodes = multiSecDoc.getElementsByTagName('Ssid');
          for (let i = 0; i < secNodes.length; i++) {
            const node = secNodes[i];
            const idx = parseInt(xmlFind(node as any, 'Index') || `${i}`, 10);
            const target = idx === 1 ? result.wifi5 : result.wifi24;
            target.authMode = xmlFind(node as any, 'WifiAuthmode') || target.authMode;
            target.wpaEncryption = xmlFind(node as any, 'WifiWpaencryptionmodes') || target.wpaEncryption;
            target.wpaPsk = xmlFind(node as any, 'WifiWpaPsk') || target.wpaPsk;
          }
        }
      } else {
        // Fallback to single-band basic & security settings
        const basic = await this.getWlanBasicSettings();
        const sec = await this.getWlanSecuritySettings();
        result.wifi24.ssid = basic.ssid;
        result.wifi24.enabled = basic.wifiEnable;
        result.wifi24.hideSsid = basic.wifiHide;
        result.wifi24.channel = basic.wifiChannel;
        result.wifi24.autoChannel = basic.wifiAutoChannel;
        result.wifi24.bandwidth = basic.wifiBandwidth;
        result.wifi24.wifiMode = basic.wifiMode;
        result.wifi24.txPower = basic.wifiTxPwr;
        result.wifi24.isolated = basic.wifiIsolated;
        result.wifi24.authMode = sec.authMode;
        result.wifi24.wpaEncryption = sec.wpaEncryptionModes;
        result.wifi24.wpaPsk = sec.wpaPsk;
      }

      // Check Guest Wi-Fi settings
      try {
        const guestDoc = await this.get('/api/wlan/guest-network');
        if (guestDoc) {
          result.guestWifi = {
            enabled: xmlFind(guestDoc, 'GuestWifiStatus') === '1' || xmlFind(guestDoc, 'WifiEnable') === '1',
            ssid: xmlFind(guestDoc, 'GuestWifiSsid') || xmlFind(guestDoc, 'WifiSsid') || 'HUAWEI-GUEST',
            wpaPsk: xmlFind(guestDoc, 'GuestWifiPassword') || xmlFind(guestDoc, 'WifiWpaPsk') || '',
            duration: parseInt(xmlFind(guestDoc, 'GuestWifiDuration') || '4', 10),
            isolate: xmlFind(guestDoc, 'GuestWifiIsolate') !== '0',
          };
        }
      } catch { /* guest network endpoint might not exist */ }

    } catch {
      // Fallback
    }

    return result;
  }

  async saveWlanBand(index: number, settings: Partial<WlanBandSettings>): Promise<boolean> {
    if (this.demoMode) {
      updateMockWlanBand(index, settings);
      return true;
    }

    try {
      await this.getToken();

      // 1. If modifying index 0 and multi-basic not supported or standard router, update single endpoints
      if (index === 0) {
        if (settings.ssid !== undefined || settings.enabled !== undefined || settings.channel !== undefined) {
          await this.setWlanBasicSettings({
            ssid: settings.ssid,
            wifiEnable: settings.enabled,
            wifiHide: settings.hideSsid,
            wifiChannel: settings.channel,
            wifiAutoChannel: settings.autoChannel,
            wifiBandwidth: settings.bandwidth,
            wifiMode: settings.wifiMode,
            wifiTxPwr: settings.txPower,
            wifiIsolated: settings.isolated,
          });
        }
        if (settings.wpaPsk !== undefined || settings.authMode !== undefined) {
          await this.setWlanSecuritySettings(
            settings.wpaPsk || '',
            settings.authMode || 'WPA2-PSK',
            settings.wpaEncryption || 'AES'
          );
        }
      }

      // 2. Also try updating multi-basic-settings for dual-band hardware
      try {
        const channelVal = settings.channel === '0' || settings.autoChannel ? '0' : (settings.channel || '0');
        const multiBasicXml = `<?xml version="1.0" encoding="UTF-8"?>
<request>
  <Ssids>
    <Ssid>
      <Index>${index}</Index>
      <WifiEnable>${settings.enabled ? '1' : '0'}</WifiEnable>
      <Ssid>${escapeXml(settings.ssid || '')}</Ssid>
      <WifiHide>${settings.hideSsid ? '1' : '0'}</WifiHide>
      <WifiChannel>${channelVal}</WifiChannel>
      <WifiBandwidth>${settings.bandwidth || '20/40'}</WifiBandwidth>
      <WifiMode>${settings.wifiMode || (index === 1 ? 'a/n/ac/ax' : 'b/g/n')}</WifiMode>
      <WifiTxPwr>${settings.txPower || '100'}</WifiTxPwr>
      <WifiIsolated>${settings.isolated ? '1' : '0'}</WifiIsolated>
    </Ssid>
  </Ssids>
</request>`;
        await this.post('/api/wlan/multi-basic-settings', multiBasicXml);
      } catch { /* ignore multi fallback */ }

      // 3. Multi security settings
      if (settings.wpaPsk !== undefined) {
        try {
          const multiSecXml = `<?xml version="1.0" encoding="UTF-8"?>
<request>
  <Ssids>
    <Ssid>
      <Index>${index}</Index>
      <WifiAuthmode>${settings.authMode || 'WPA2-PSK'}</WifiAuthmode>
      <WifiBasicencryptionmodes>NONE</WifiBasicencryptionmodes>
      <WifiWpaencryptionmodes>${settings.wpaEncryption || 'AES'}</WifiWpaencryptionmodes>
      <WifiWpaPsk>${escapeXml(settings.wpaPsk)}</WifiWpaPsk>
    </Ssid>
  </Ssids>
</request>`;
          await this.post('/api/wlan/multi-security-settings', multiSecXml);
        } catch { /* ignore */ }
      }

      return true;
    } catch {
      return false;
    }
  }

  async saveGuestWifi(guest: GuestWifiSettings): Promise<boolean> {
    if (this.demoMode) {
      updateMockGuestWifi(guest);
      return true;
    }

    try {
      await this.getToken();
      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<request>
  <GuestWifiStatus>${guest.enabled ? '1' : '0'}</GuestWifiStatus>
  <GuestWifiSsid>${escapeXml(guest.ssid)}</GuestWifiSsid>
  <GuestWifiPassword>${escapeXml(guest.wpaPsk)}</GuestWifiPassword>
  <GuestWifiDuration>${guest.duration}</GuestWifiDuration>
  <GuestWifiIsolate>${guest.isolate ? '1' : '0'}</GuestWifiIsolate>
</request>`;
      const doc = await this.post('/api/wlan/guest-network', xml);
      const res = doc.documentElement?.textContent || '';
      return res === 'OK' || res.includes('OK') || xmlFind(doc, 'response') === 'OK';
    } catch {
      return false;
    }
  }

  // --- إدارة الأجهزة المتصلة والحظر وفلترة الماك (Connected Devices & MAC Filter) ---

  async getConnectedDevices(): Promise<ConnectedDevice[]> {
    if (this.demoMode) {
      const mockDevs = getMockConnectedDevices();
      return mockDevs.map(d => ({
        ...d,
        customName: getCustomDeviceName(d.macAddress),
      }));
    }

    const devices: ConnectedDevice[] = [];
    const seenMacs = new Set<string>();

    // 1. Fetch Wi-Fi Host List
    try {
      const doc = await this.get('/api/wlan/host-list');
      const hosts = doc.getElementsByTagName('Host');
      for (let i = 0; i < hosts.length; i++) {
        const host = hosts[i];
        const mac = (xmlFind(host as any, 'MacAddress') || '').toUpperCase();
        if (!mac || seenMacs.has(mac)) continue;
        seenMacs.add(mac);

        const hostName = xmlFind(host as any, 'HostName') || '';
        const ip = xmlFind(host as any, 'IpAddress') || '';
        const time = xmlFind(host as any, 'AssociatedTime') || '';
        const ssid = xmlFind(host as any, 'AssociatedSsid') || '';
        const iface = xmlFind(host as any, 'InterfaceType') || '';
        const radioFreq = xmlFind(host as any, 'RadioFrequency') || '';

        // Determine connection type
        let connType: '2.4GHz' | '5GHz' | 'LAN' | 'Unknown' = '2.4GHz';
        if (ssid.toUpperCase().includes('5G') || iface.includes('5G') || radioFreq.includes('5')) {
          connType = '5GHz';
        } else if (ssid === 'LAN' || iface.toLowerCase().includes('eth') || iface.toLowerCase().includes('lan')) {
          connType = 'LAN';
        }

        const vendorInfo = resolveMacVendor(mac, hostName);

        devices.push({
          macAddress: mac,
          ipAddress: ip,
          hostName: hostName || vendorInfo.label,
          customName: getCustomDeviceName(mac),
          associatedTime: time,
          associatedSsid: ssid || (connType === '5GHz' ? 'Wi-Fi 5GHz' : 'Wi-Fi 2.4GHz'),
          connectionType: connType,
          vendor: vendorInfo.vendor,
          deviceType: vendorInfo.deviceType,
          isRandomizedMac: vendorInfo.isRandomized,
          downloadRate: 0,
          uploadRate: 0,
          signalStrength: 85,
        });
      }
    } catch { /* ignore */ }

    // 2. Fetch LAN Host Info (Ethernet wired connections)
    try {
      const doc2 = await this.get('/api/lan/HostInfo');
      const hosts2 = doc2.getElementsByTagName('Host');
      for (let i = 0; i < hosts2.length; i++) {
        const host = hosts2[i];
        const mac = (xmlFind(host as any, 'MacAddress') || '').toUpperCase();
        if (!mac || seenMacs.has(mac)) continue;
        seenMacs.add(mac);

        const hostName = xmlFind(host as any, 'HostName') || '';
        const ip = xmlFind(host as any, 'IpAddress') || '';
        const vendorInfo = resolveMacVendor(mac, hostName);

        devices.push({
          macAddress: mac,
          ipAddress: ip,
          hostName: hostName || vendorInfo.label,
          customName: getCustomDeviceName(mac),
          associatedTime: '-',
          associatedSsid: 'LAN',
          connectionType: 'LAN',
          vendor: vendorInfo.vendor,
          deviceType: vendorInfo.deviceType,
          isRandomizedMac: vendorInfo.isRandomized,
          downloadRate: 0,
          uploadRate: 0,
          signalStrength: 100,
        });
      }
    } catch { /* ignore */ }

    // 3. Try to enrich devices with throughput rate statistics if available
    try {
      const statDoc = await this.get('/api/wlan/station-information');
      if (statDoc) {
        const stations = statDoc.getElementsByTagName('Station');
        for (let i = 0; i < stations.length; i++) {
          const st = stations[i];
          const mac = (xmlFind(st as any, 'MacAddress') || '').toUpperCase();
          const dev = devices.find(d => d.macAddress === mac);
          if (dev) {
            const rx = parseInt(xmlFind(st as any, 'RxRate') || '0', 10);
            const tx = parseInt(xmlFind(st as any, 'TxRate') || '0', 10);
            if (rx > 0) dev.downloadRate = rx * 1024;
            if (tx > 0) dev.uploadRate = tx * 1024;
          }
        }
      }
    } catch { /* station info optional */ }

    return devices;
  }

  async getBlockedDevices(): Promise<BlockedHost[]> {
    if (this.demoMode) return getMockBlockedDevices();

    const blocked: BlockedHost[] = [];
    try {
      // Check standard Huawei MAC Filter
      const doc = await this.get('/api/wlan/mac-filter');
      const macs = doc.getElementsByTagName('mac_address');
      for (let i = 0; i < macs.length; i++) {
        const mac = macs[i]?.textContent?.trim().toUpperCase();
        if (mac) {
          blocked.push({
            macAddress: mac,
            hostName: getCustomDeviceName(mac) || resolveMacVendor(mac).label,
            blockTime: 'محظور بقائمة الراوتر',
          });
        }
      }
    } catch { /* ignore */ }

    // Also try multi-macfilter
    try {
      const doc2 = await this.get('/api/wlan/multi-macfilter-settings');
      const macs2 = doc2.getElementsByTagName('Mac');
      for (let i = 0; i < macs2.length; i++) {
        const mac = macs2[i]?.textContent?.trim().toUpperCase();
        if (mac && !blocked.some(b => b.macAddress === mac)) {
          blocked.push({
            macAddress: mac,
            hostName: getCustomDeviceName(mac) || resolveMacVendor(mac).label,
            blockTime: 'محظور بقائمة الراوتر',
          });
        }
      }
    } catch { /* ignore */ }

    return blocked;
  }

  async blockDevice(mac: string, hostName: string = ''): Promise<boolean> {
    if (this.demoMode) {
      return mockBlockDevice(mac, hostName);
    }
    try {
      await this.getToken();
      // Try standard block-host
      const xml = `<?xml version="1.0" encoding="UTF-8"?><request><MacFilterType>1</MacFilterType><MacAddress>${mac}</MacAddress></request>`;
      const doc = await this.post('/api/wlan/block-host', xml);
      const res = doc.documentElement?.textContent || '';
      if (res === 'OK' || res.includes('OK') || xmlFind(doc, 'response') === 'OK') {
        return true;
      }

      // Alternative: add to mac-filter blacklist
      const filterDoc = await this.get('/api/wlan/mac-filter');
      const existingMacs: string[] = [];
      const macNodes = filterDoc.getElementsByTagName('mac_address');
      for (let i = 0; i < macNodes.length; i++) {
        const m = macNodes[i]?.textContent?.trim();
        if (m) existingMacs.push(m);
      }
      if (!existingMacs.includes(mac)) {
        existingMacs.push(mac);
      }
      const macXml = existingMacs.map(m => `<mac_address>${m}</mac_address>`).join('');
      const filterXml = `<?xml version="1.0" encoding="UTF-8"?><request><filter_policy>1</filter_policy><macfilter_status>1</macfilter_status><mac_addresses>${macXml}</mac_addresses></request>`;
      const postRes = await this.post('/api/wlan/mac-filter', filterXml);
      return postRes.documentElement?.textContent?.includes('OK') || xmlFind(postRes, 'response') === 'OK';
    } catch {
      return false;
    }
  }

  async unblockDevice(mac: string): Promise<boolean> {
    if (this.demoMode) {
      return mockUnblockDevice(mac);
    }
    try {
      await this.getToken();
      // Try unblock-host
      try {
        const xml = `<?xml version="1.0" encoding="UTF-8"?><request><MacFilterType>0</MacFilterType><MacAddress>${mac}</MacAddress></request>`;
        const doc = await this.post('/api/wlan/unblock-host', xml);
        const res = doc.documentElement?.textContent || '';
        if (res === 'OK' || res.includes('OK') || xmlFind(doc, 'response') === 'OK') {
          return true;
        }
      } catch { /* try mac-filter fallback */ }

      // Fallback: update mac-filter
      const filterDoc = await this.get('/api/wlan/mac-filter');
      const existingMacs: string[] = [];
      const macNodes = filterDoc.getElementsByTagName('mac_address');
      for (let i = 0; i < macNodes.length; i++) {
        const m = macNodes[i]?.textContent?.trim();
        if (m && m.toUpperCase() !== mac.toUpperCase()) {
          existingMacs.push(m);
        }
      }
      const macXml = existingMacs.map(m => `<mac_address>${m}</mac_address>`).join('');
      const filterXml = `<?xml version="1.0" encoding="UTF-8"?><request><filter_policy>1</filter_policy><macfilter_status>1</macfilter_status><mac_addresses>${macXml}</mac_addresses></request>`;
      const postRes = await this.post('/api/wlan/mac-filter', filterXml);
      return postRes.documentElement?.textContent?.includes('OK') || xmlFind(postRes, 'response') === 'OK';
    } catch {
      return false;
    }
  }

  // --- الهوائي وتجديد الاتصال والآيبي ---

  async getAntennaType(): Promise<{ type: string; port1: string; port2: string; status: string }> {
    if (this.demoMode) return getMockAntennaState();
    try {
      let statusDoc: Document | null = null;
      let setTypeDoc: Document | null = null;

      try {
        statusDoc = await this.get('/api/device/antenna_status');
      } catch { /* ignore */ }

      try {
        setTypeDoc = await this.get('/api/device/antenna_set_type');
      } catch { /* ignore */ }

      const ant1 = statusDoc ? (xmlFind(statusDoc, 'antenna1_status') || xmlFind(statusDoc, 'antenna1type') || '0') : '0';
      const ant2 = statusDoc ? (xmlFind(statusDoc, 'antenna2_status') || xmlFind(statusDoc, 'antenna2type') || '0') : '0';

      const p1 = ant1 === '1' ? 'External' : 'Internal';
      const p2 = ant2 === '1' ? 'External' : 'Internal';

      let overall = 'Auto';
      if (ant1 === '0' && ant2 === '0') overall = 'Internal';
      else if (ant1 === '1' && ant2 === '1') overall = 'External';
      else if (ant1 !== ant2) overall = 'Mixed';

      const configured = setTypeDoc ? xmlFind(setTypeDoc, 'antennasettype') : '0';

      return {
        type: configured || '0',
        port1: p1,
        port2: p2,
        status: overall,
      };
    } catch {
      return { type: '0', port1: 'Internal', port2: 'Internal', status: 'Internal' };
    }
  }

  async setAntennaType(type: string): Promise<boolean> {
    if (this.demoMode) {
      setMockAntennaState(type);
      return true;
    }
    try {
      await this.getToken();
      const xml1 = `<?xml version="1.0" encoding="UTF-8"?><request><antennasettype>${type}</antennasettype></request>`;
      const doc = await this.post('/api/device/antenna_set_type', xml1).catch(() => null);
      if (doc && (doc.documentElement?.textContent === 'OK' || doc.documentElement?.textContent?.includes('OK'))) {
        return true;
      }
      const xml2 = `<?xml version="1.0" encoding="UTF-8"?><request><antenna_type>${type}</antenna_type></request>`;
      const doc2 = await this.post('/api/device/antenna_settings', xml2).catch(() => null);
      return doc2?.documentElement?.textContent === 'OK' || doc2?.documentElement?.textContent?.includes('OK') || false;
    } catch {
      return false;
    }
  }

  async refreshIp(): Promise<boolean> {
    if (this.demoMode) {
      await new Promise(r => setTimeout(r, 600));
      rotateMockWanIp();
      return true;
    }
    try {
      // 1. Trigger PLMN search which forces immediate PDP renegotiation
      try {
        await this.get('/api/net/plmn-list');
      } catch { /* ignore */ }

      // 2. Perform fast data switch reconnect to guarantee a new WAN IP
      try {
        await this.toggleData(false);
        await new Promise(r => setTimeout(r, 800));
        await this.toggleData(true);
      } catch { /* ignore */ }

      return true;
    } catch {
      return false;
    }
  }

  async getWanIp(): Promise<string> {
    if (this.demoMode) return getMockWanIp();
    try {
      const dev = await this.getDeviceInfo();
      return dev.wanIpAddress || '';
    } catch {
      return '';
    }
  }

  async measureLatency(): Promise<number> {
    if (this.demoMode) {
      return Math.round(20 + Math.random() * 25);
    }
    const start = performance.now();
    try {
      await this.getStatus();
      return Math.round(performance.now() - start);
    } catch {
      return -1;
    }
  }

  // --- التحكم بالجهاز (إعادة التشغيل وإيقاف التشغيل) ---

  async controlDevice(action: 'reboot' | 'shutdown'): Promise<boolean> {
    if (this.demoMode) return true;
    try {
      await this.getToken();
      const code = action === 'reboot' ? '1' : '4';
      const xml = `<?xml version="1.0" encoding="UTF-8"?><request><Control>${code}</Control></request>`;
      const doc = await this.post('/api/device/control', xml);
      const res = doc.documentElement?.textContent || '';
      return res === 'OK' || res.includes('OK') || xmlFind(doc, 'response') === 'OK';
    } catch (e: any) {
      // When router reboots immediately, network connection may drop (ECONNRESET/abort), which is expected
      if (action === 'reboot') return true;
      return false;
    }
  }

  async toggleData(enable: boolean): Promise<boolean> {
    if (this.demoMode) return true;
    try {
      await this.getToken();
      const xml = `<?xml version="1.0" encoding="UTF-8"?><request><dataswitch>${enable ? '1' : '0'}</dataswitch></request>`;
      const doc = await this.post('/api/dialup/mobile-dataswitch', xml);
      const res = doc.documentElement?.textContent || '';
      return res === 'OK' || res.includes('OK') || xmlFind(doc, 'response') === 'OK';
    } catch {
      return false;
    }
  }

  // --- نظام الرسائل القصيرة SMS ---

  private parseSmsNodes(doc: Document): SmsMessage[] {
    const container = doc.getElementsByTagName('Messages')[0] || doc.getElementsByTagName('messages')[0];
    if (!container) return [];

    const msgNodes = container.getElementsByTagName('Message').length > 0
      ? container.getElementsByTagName('Message')
      : container.getElementsByTagName('message');

    const messages: SmsMessage[] = [];
    for (let i = 0; i < msgNodes.length; i++) {
      const node = msgNodes[i];
      const idx = node.getElementsByTagName('Index')[0]?.textContent?.trim() ||
        node.getElementsByTagName('index')[0]?.textContent?.trim();
      const phone = node.getElementsByTagName('Phone')[0]?.textContent?.trim() ||
        node.getElementsByTagName('phone')[0]?.textContent?.trim() ||
        node.getElementsByTagName('Sender')[0]?.textContent?.trim() ||
        node.getElementsByTagName('sender')[0]?.textContent?.trim() || '';
      const rawContent = node.getElementsByTagName('Content')[0]?.textContent ||
        node.getElementsByTagName('content')[0]?.textContent ||
        node.getElementsByTagName('Text')[0]?.textContent ||
        node.getElementsByTagName('text')[0]?.textContent || '';
      const date = node.getElementsByTagName('Date')[0]?.textContent?.trim() ||
        node.getElementsByTagName('date')[0]?.textContent?.trim() || '';

      // Discard any phantom nodes that have no index and no phone and no content
      if (!idx && !phone && !rawContent) continue;

      const decodedContent = decodeUcs2OrText(rawContent);

      messages.push({
        index: idx || String(i + 1),
        phone,
        content: decodedContent,
        date,
        type: parseInt(node.getElementsByTagName('SmsType')[0]?.textContent || node.getElementsByTagName('smstype')[0]?.textContent || '1'),
        status: parseInt(node.getElementsByTagName('Smstat')[0]?.textContent || node.getElementsByTagName('smstat')[0]?.textContent || '1'),
      });
    }
    return messages;
  }

  async getSmsList(page: number = 1, count: number = 20): Promise<SmsMessage[]> {
    if (this.demoMode) return getMockSmsList();

    const safeCount = Math.min(Math.max(1, count), 20);

    const checkIsError = (d: Document | null | undefined): { isErr: boolean; code: string } => {
      if (!d || !d.documentElement) return { isErr: true, code: 'EMPTY' };
      if (d.documentElement.nodeName.toLowerCase() === 'error' || d.getElementsByTagName('error').length > 0) {
        const code = xmlFind(d, 'code') || xmlFind(d, 'Code') || 'UNKNOWN';
        return { isErr: true, code };
      }
      return { isErr: false, code: '' };
    };

    const hasMessages = (d: Document | null | undefined): boolean => {
      if (!d) return false;
      return d.getElementsByTagName('Messages').length > 0 || d.getElementsByTagName('messages').length > 0;
    };

    const xmlPascal = `<?xml version="1.0" encoding="UTF-8"?><request><PageIndex>${page}</PageIndex><ReadCount>${safeCount}</ReadCount><BoxType>1</BoxType><SortType>0</SortType><Ascending>0</Ascending><UnreadPreferred>0</UnreadPreferred></request>`;

    // Multi-attempt resilient loop (handles single-use tokens & auth refreshes)
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        if (!this.token || this.tokenQueue.length === 0) {
          await this.getToken();
        }

        let doc = await this.post('/api/sms/sms-list', xmlPascal);
        let errCheck = checkIsError(doc);

        // If not logged in (100003), attempt silent auto-relogin
        if (errCheck.isErr && (errCheck.code === '100003' || errCheck.code === '125001')) {
          const relogged = await this.tryAutoRelogin();
          if (relogged) {
            await this.getToken();
            doc = await this.post('/api/sms/sms-list', xmlPascal);
            errCheck = checkIsError(doc);
          }
        }

        // If CSRF token invalid (125002 / 125003), refresh token and retry
        if (errCheck.isErr && (errCheck.code === '125002' || errCheck.code === '125003')) {
          this.tokenQueue = [];
          this.token = '';
          await this.getToken();
          doc = await this.post('/api/sms/sms-list', xmlPascal);
          errCheck = checkIsError(doc);
        }

        // Fallback Variant: camelCase if PascalCase returned error or had no messages
        if (errCheck.isErr || !hasMessages(doc)) {
          const xmlCamel = `<?xml version="1.0" encoding="UTF-8"?><request><pageindex>${page}</pageindex><readcount>${safeCount}</readcount><boxType>1</boxType><sortType>0</sortType><ascending>0</ascending><unreadPreferred>0</unreadPreferred></request>`;
          const doc2 = await this.post('/api/sms/sms-list', xmlCamel).catch(() => null);
          if (doc2 && !checkIsError(doc2).isErr && hasMessages(doc2)) {
            doc = doc2;
            errCheck = { isErr: false, code: '' };
          } else {
            // Fallback Variant: BoxType 0 (All)
            const xmlAll = `<?xml version="1.0" encoding="UTF-8"?><request><PageIndex>${page}</PageIndex><ReadCount>${safeCount}</ReadCount><BoxType>0</BoxType><SortType>0</SortType><Ascending>0</Ascending><UnreadPreferred>0</UnreadPreferred></request>`;
            const doc3 = await this.post('/api/sms/sms-list', xmlAll).catch(() => null);
            if (doc3 && !checkIsError(doc3).isErr && hasMessages(doc3)) {
              doc = doc3;
              errCheck = { isErr: false, code: '' };
            }
          }
        }

        if (!errCheck.isErr && hasMessages(doc)) {
          return this.parseSmsNodes(doc);
        }

        if (attempt < 3) {
          await new Promise(r => setTimeout(r, 250));
        }
      } catch (e) {
        if (attempt === 3) {
          console.error('getSmsList failed after 3 attempts:', e);
          return [];
        }
        await new Promise(r => setTimeout(r, 250));
      }
    }

    return [];
  }

  async getSmsCount(): Promise<SmsCount> {
    if (this.demoMode) return getMockSmsCount();
    try {
      const doc = await this.get('/api/sms/sms-count');
      return {
        localUnread: parseInt(xmlFind(doc, 'LocalUnread')) || 0,
        localInbox: parseInt(xmlFind(doc, 'LocalInbox')) || 0,
        localOutbox: parseInt(xmlFind(doc, 'LocalOutbox')) || 0,
        localDraft: parseInt(xmlFind(doc, 'LocalDraft')) || 0,
        localDeleted: parseInt(xmlFind(doc, 'LocalDeleted')) || 0,
        simUnread: parseInt(xmlFind(doc, 'SimUnread')) || 0,
        simInbox: parseInt(xmlFind(doc, 'SimInbox')) || 0,
        simOutbox: parseInt(xmlFind(doc, 'SimOutbox')) || 0,
        simDraft: parseInt(xmlFind(doc, 'SimDraft')) || 0,
        localMax: parseInt(xmlFind(doc, 'LocalMax')) || 500,
        simMax: parseInt(xmlFind(doc, 'SimMax')) || 50,
      };
    } catch {
      return getMockSmsCount();
    }
  }

  async sendSms(phone: string, message: string): Promise<boolean> {
    if (this.demoMode) return true;
    try {
      await this.getToken();
      // Format local router date: YYYY-MM-DD HH:mm:ss
      const d = new Date();
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const hours = String(d.getHours()).padStart(2, '0');
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const seconds = String(d.getSeconds()).padStart(2, '0');
      const now = `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;

      const cleanPhone = phone.replace(/[^\d+]/g, '');
      const escapedMessage = escapeXml(message);
      const xml = `<?xml version="1.0" encoding="UTF-8"?><request><Index>-1</Index><Phones><Phone>${cleanPhone}</Phone></Phones><Sca></Sca><Content>${escapedMessage}</Content><Length>${message.length}</Length><Reserved>1</Reserved><Date>${now}</Date></request>`;

      const doc = await this.post('/api/sms/send-sms', xml);
      const content = doc.documentElement?.textContent || '';
      return content === 'OK' || content.includes('OK') || xmlFind(doc, 'response') === 'OK';
    } catch {
      return false;
    }
  }

  async deleteSms(index: string): Promise<boolean> {
    if (this.demoMode) return true;
    try {
      await this.getToken();
      const xml = `<?xml version="1.0" encoding="UTF-8"?><request><Index>${index}</Index></request>`;
      const doc = await this.post('/api/sms/delete-sms', xml);
      const res = doc.documentElement?.textContent || '';
      return res === 'OK' || res.includes('OK') || xmlFind(doc, 'response') === 'OK';
    } catch {
      return false;
    }
  }

  // --- نظام أكواد USSD ---

  async sendUssd(code: string): Promise<UssdResult> {
    if (this.demoMode) {
      if (code.includes('142') || code.includes('1500') || code.includes('166') || code.includes('100')) {
        return { content: 'رصيد حسابك المتاح هو 125.50 ريال سعودي. باقة 5G اللامحدودة نشطة حتى 2026-10-01.', type: 1 };
      }
      return { content: `تم استلام الرمز ${code} بنجاح من الشبكة. الرجاء المتابعة.`, type: 1 };
    }
    try {
      await this.getToken();
      const escapedCode = escapeXml(code.trim());
      const xml = `<?xml version="1.0" encoding="UTF-8"?><request><content>${escapedCode}</content><codeType>CodeTypeRequest</codeType><timeout></timeout></request>`;
      const doc = await this.post('/api/ussd/send', xml);
      const res = doc.documentElement?.textContent || '';

      if (res === 'OK' || res.includes('OK') || xmlFind(doc, 'response') === 'OK') {
        // Poll for USSD network result with up to 3 attempts (1.5s interval)
        for (let attempt = 0; attempt < 3; attempt++) {
          await new Promise(r => setTimeout(r, 1500));
          const result = await this.getUssdResult();
          if (result.content && !result.error) {
            return result;
          }
        }
        return this.getUssdResult();
      }

      const errCode = xmlFind(doc, 'code');
      return { content: `تعذر تنفيذ كود USSD (رمز: ${errCode || res || 'غير مدعوم من الشريحة'})`, error: true, code: errCode };
    } catch (e: any) {
      return { content: `خطأ في الاتصال: ${e.message || 'Timeout'}`, error: true };
    }
  }

  async getUssdResult(): Promise<UssdResult> {
    if (this.demoMode) {
      return { content: 'رصيد حسابك هو 125.50 ريال سعودي.', type: 1 };
    }
    try {
      const doc = await this.get('/api/ussd/get');
      const rawContent = xmlFind(doc, 'content');
      const typeStr = xmlFind(doc, 'type');
      const type = typeStr ? parseInt(typeStr) : 1;
      // Decode UCS-2 hex if cellular network responded in hex
      const content = decodeUcs2OrText(rawContent);
      return { content, type };
    } catch {
      return { content: 'لا توجد استجابة من الشبكة', error: true };
    }
  }

  async testConnection(): Promise<boolean> {
    if (this.demoMode) return true;
    try {
      await this.getStatus();
      return true;
    } catch {
      return false;
    }
  }
}
