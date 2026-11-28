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
import { calcQam, decodeTowerCell, decodeUcs2OrText, getArfcnDetails } from '../../utils/bandInfo';
import { getCustomDeviceName, resolveMacVendor } from '../../utils/macVendors';
import { computeHiLinkPassword } from '../crypto/sha256';
import {
  createDefaultTransport,
  escapeXml,
  isHiLinkOk,
  isRouterError,
  parseHiLinkXml,
  RouterError,
  sanitizeCookieHeader,
  xmlText,
  type IRouterTransport,
} from '../transport/RouterTransport';
import type { IRouterClient, WlanBandKey } from './RouterClient';

const STORAGE_SESSION_KEY = 'hmanager_session';
const STORAGE_TOKEN_KEY = 'hmanager_token';

/**
 * FIFO async mutex ensuring only one POST / auth / token-refresh runs against the router at once.
 */
class AsyncMutex {
  private tail: Promise<void> = Promise.resolve();

  async run<T>(task: () => Promise<T>): Promise<T> {
    const prev = this.tail;
    let release!: () => void;
    this.tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await task();
    } finally {
      release();
    }
  }
}

/**
 * Concurrency semaphore limiting parallel GET requests against embedded router HTTP daemons.
 */
class AsyncSemaphore {
  private active = 0;
  private readonly max: number;
  private readonly waiters: Array<() => void> = [];

  constructor(max: number) {
    this.max = max;
  }

  async acquire(signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) {
      throw new RouterError('OFFLINE', 'تم إلغاء الطلب');
    }
    if (this.active < this.max) {
      this.active++;
      return;
    }

    await new Promise<void>((resolve, reject) => {
      const wake = () => {
        if (signal) signal.removeEventListener('abort', onAbort);
        this.active++;
        resolve();
      };
      const onAbort = () => {
        const idx = this.waiters.indexOf(wake);
        if (idx >= 0) this.waiters.splice(idx, 1);
        reject(new RouterError('OFFLINE', 'تم إلغاء الطلب'));
      };
      if (signal) signal.addEventListener('abort', onAbort, { once: true });
      this.waiters.push(wake);
    });
  }

  release(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.waiters.shift();
    if (next) next();
  }
}

function delayAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.reject(new RouterError('OFFLINE', 'تم إلغاء العملية'));
  }
  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new RouterError('OFFLINE', 'تم إلغاء العملية'));
    };
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

function directChildText(parent: Element, tagName: string): string {
  const lower = tagName.toLowerCase();
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child.nodeName.toLowerCase() === lower) {
      return child.textContent?.trim() ?? '';
    }
  }
  return '';
}

function hasDirectChild(parent: Element, tagName: string): boolean {
  const lower = tagName.toLowerCase();
  for (let i = 0; i < parent.children.length; i++) {
    if (parent.children[i].nodeName.toLowerCase() === lower) {
      return true;
    }
  }
  return false;
}

function setDirectChildText(doc: Document, parent: Element, tagName: string, value: string): void {
  const lower = tagName.toLowerCase();
  for (let i = 0; i < parent.children.length; i++) {
    const child = parent.children[i];
    if (child.nodeName.toLowerCase() === lower) {
      child.textContent = value;
      return;
    }
  }
  const el = doc.createElement(tagName);
  el.textContent = value;
  parent.appendChild(el);
}

function serializeXmlElement(el: Element): string {
  if (typeof XMLSerializer !== 'undefined') {
    return new XMLSerializer().serializeToString(el);
  }
  if (!el.children || el.children.length === 0) {
    return `<${el.nodeName}>${escapeXml(el.textContent ?? '')}</${el.nodeName}>`;
  }
  let inner = '';
  for (let i = 0; i < el.children.length; i++) {
    inner += serializeXmlElement(el.children[i]);
  }
  return `<${el.nodeName}>${inner}</${el.nodeName}>`;
}

function normalizeMac(mac: string): string {
  return mac.trim().replace(/-/g, ':').toUpperCase();
}

function pickIpv4(rawIp: string): string {
  if (!rawIp) return '';
  const parts = rawIp
    .split(/[;,\s]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const ipv4 = parts.find((p) => /^\d{1,3}(\.\d{1,3}){3}$/.test(p));
  return ipv4 ?? parts[0] ?? '';
}

function parseIntSafe(raw: string, fallback = 0): number {
  const cleaned = raw.replace(/dBm|dB|[<>=]/gi, '').trim();
  const parsed = parseInt(cleaned, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function parseOptionalInt(raw: string): number | undefined {
  const cleaned = raw.replace(/dBm|dB|[<>=]/gi, '').trim();
  if (!cleaned) return undefined;
  const parsed = parseInt(cleaned, 10);
  return Number.isNaN(parsed) ? undefined : parsed;
}

function toActionFailure(err: unknown, fallbackMsg: string): ActionResult {
  if (isRouterError(err)) {
    return { ok: false, error: err.message, code: err.hilinkCode ?? err.code };
  }
  return { ok: false, error: err instanceof Error ? err.message : fallbackMsg };
}

/**
 * Strictly live Huawei HiLink client (zero mockData imports or fallbacks).
 * Handles serialized CSRF token rotation, mutex-protected writes, semaphore-limited reads,
 * and strict B525s-65a XML protocol compatibility.
 */
export class HiLinkRouterClient implements IRouterClient {
  readonly mode = 'live' as const;

  private host: string;
  private readonly transport: IRouterTransport;
  private readonly writeMutex = new AsyncMutex();
  private readonly readSemaphore = new AsyncSemaphore(2);
  private readonly authLostListeners = new Set<() => void>();

  private session = '';
  private tokenQueue: string[] = [];

  constructor(host = '192.168.8.1', transport?: IRouterTransport) {
    this.host = host;
    this.transport = transport ?? createDefaultTransport();
    this.restoreSessionFromStorage();
  }

  private restoreSessionFromStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const savedSession = localStorage.getItem(STORAGE_SESSION_KEY);
      const savedToken = localStorage.getItem(STORAGE_TOKEN_KEY);
      if (savedSession) {
        this.session = sanitizeCookieHeader(savedSession);
      }
      if (savedToken && savedToken.trim()) {
        this.tokenQueue = [savedToken.trim()];
      }
    } catch {
      // Ignore storage access errors
    }
  }

  private persistSession(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      if (this.session) {
        localStorage.setItem(STORAGE_SESSION_KEY, this.session);
      } else {
        localStorage.removeItem(STORAGE_SESSION_KEY);
      }
      if (this.tokenQueue.length > 0) {
        localStorage.setItem(STORAGE_TOKEN_KEY, this.tokenQueue[0]);
      } else {
        localStorage.removeItem(STORAGE_TOKEN_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  private clearLegacyPasswordStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.removeItem('hmanager_remember_pass');
      localStorage.removeItem('hmanager_classic_pass');
      localStorage.removeItem('hmanager_remember');
    } catch {
      // Ignore
    }
  }

  private clearAuthState(): void {
    this.session = '';
    this.tokenQueue = [];
    this.persistSession();
  }

  private setSession(rawCookie: string): void {
    const cleaned = sanitizeCookieHeader(rawCookie);
    if (!cleaned) return;
    this.session = cleaned;
    this.persistSession();
  }

  private enqueueTokens(tokens: string[]): void {
    for (const raw of tokens) {
      const token = raw.trim();
      if (!token) continue;
      if (!this.tokenQueue.includes(token)) {
        this.tokenQueue.push(token);
      }
    }
    this.persistSession();
  }

  private consumeQueuedToken(): string | undefined {
    const next = this.tokenQueue.shift();
    this.persistSession();
    return next;
  }

  private emitAuthLost(): void {
    this.clearAuthState();
    for (const listener of this.authLostListeners) {
      try {
        listener();
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  getHost(): string {
    return this.host;
  }

  getSessionCookie(): string | null {
    return this.session || null;
  }

  setHost(host: string): void {
    const normalized = host.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    if (!normalized) return;
    if (normalized !== this.host) {
      this.host = normalized;
      this.clearAuthState();
    }
  }

  onAuthLost(listener: () => void): () => void {
    this.authLostListeners.add(listener);
    return () => {
      this.authLostListeners.delete(listener);
    };
  }

  // ---------------------------------------------------------------------------
  // Low-level Transport Primitives
  // ---------------------------------------------------------------------------

  private async rawGet(
    path: string,
    options?: { signal?: AbortSignal; acceptSetCookie?: boolean; includeCookie?: boolean; timeoutMs?: number }
  ): Promise<{ doc: Document; setCookie?: string; tokens: string[] }> {
    const res = await this.transport.send({
      host: this.host,
      path,
      method: 'GET',
      cookie: options?.includeCookie === false ? undefined : this.session || undefined,
      signal: options?.signal,
      timeoutMs: options?.timeoutMs,
    });

    if (res.setCookie && (options?.acceptSetCookie || !this.session)) {
      this.setSession(res.setCookie);
    }
    if (res.tokens.length > 0) {
      this.enqueueTokens(res.tokens);
    }

    try {
      const doc = parseHiLinkXml(res.body);
      return { doc, setCookie: res.setCookie, tokens: res.tokens };
    } catch (err) {
      if (isRouterError(err) && err.code === 'AUTH_REQUIRED') {
        this.emitAuthLost();
      }
      throw err;
    }
  }

  private async getXml(path: string, signal?: AbortSignal, timeoutMs?: number): Promise<Document> {
    await this.readSemaphore.acquire(signal);
    try {
      const { doc } = await this.rawGet(path, { signal, timeoutMs });
      return doc;
    } finally {
      this.readSemaphore.release();
    }
  }

  /**
   * Fetches a fresh CSRF token from `/api/webserver/token` while preserving the active session.
   * ONLY slices `.substring(32)` here per Huawei's `/api/webserver/token` 64-char format.
   * Must be called inside `writeMutex`.
   */
  private async fetchWebserverTokenLocked(signal?: AbortSignal): Promise<string> {
    const { doc, tokens } = await this.rawGet('/api/webserver/token', {
      signal,
      acceptSetCookie: false,
    });
    const rawToken = xmlText(doc, 'token');
    if (rawToken) {
      const normalized = rawToken.length >= 64 ? rawToken.substring(32) : rawToken;
      this.enqueueTokens([normalized]);
      return normalized;
    }
    if (tokens.length > 0) {
      return tokens[0];
    }
    throw new RouterError('TOKEN_INVALID', 'تعذر الحصول على رمز التحقق من الراوتر');
  }

  /**
   * Serialized POST with single-shot CSRF refresh on `TOKEN_INVALID` (`125002`/`125003`).
   */
  private async postXml(
    path: string,
    xmlBody: string,
    options?: { signal?: AbortSignal; timeoutMs?: number; allowTokenRetry?: boolean }
  ): Promise<Document> {
    const allowTokenRetry = options?.allowTokenRetry ?? true;

    return this.writeMutex.run(async () => {
      const executeOnce = async (): Promise<Document> => {
        let token = this.consumeQueuedToken();
        if (!token) {
          await this.fetchWebserverTokenLocked(options?.signal);
          token = this.consumeQueuedToken();
        }
        if (!token) {
          throw new RouterError('TOKEN_INVALID', 'لا يوجد رمز تحقق متاح للطلب');
        }

        const res = await this.transport.send({
          host: this.host,
          path,
          method: 'POST',
          body: xmlBody,
          cookie: this.session || undefined,
          token,
          signal: options?.signal,
          timeoutMs: options?.timeoutMs,
        });

        if (res.setCookie && !this.session) {
          this.setSession(res.setCookie);
        }
        if (res.tokens.length > 0) {
          this.enqueueTokens(res.tokens);
        }

        return parseHiLinkXml(res.body);
      };

      try {
        return await executeOnce();
      } catch (err) {
        if (isRouterError(err) && err.code === 'AUTH_REQUIRED') {
          this.emitAuthLost();
          throw err;
        }
        if (allowTokenRetry && isRouterError(err) && err.code === 'TOKEN_INVALID') {
          this.tokenQueue = [];
          await this.fetchWebserverTokenLocked(options?.signal);
          try {
            return await executeOnce();
          } catch (retryErr) {
            if (isRouterError(retryErr) && retryErr.code === 'AUTH_REQUIRED') {
              this.emitAuthLost();
            }
            throw retryErr;
          }
        }
        throw err;
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Auth & Capabilities
  // ---------------------------------------------------------------------------

  async checkLoginState(signal?: AbortSignal): Promise<LoginStateInfo> {
    const doc = await this.getXml('/api/user/state-login', signal);
    const stateStr = xmlText(doc, 'State');
    const state = stateStr ? parseInt(stateStr, 10) : -1;
    const ptStr = xmlText(doc, 'password_type');
    const passwordType = ptStr ? parseInt(ptStr, 10) : 4;
    const username = xmlText(doc, 'Username') || undefined;

    return {
      loggedIn: state === 0,
      passwordType: Number.isNaN(passwordType) ? 4 : passwordType,
      username,
    };
  }

  async login(username: string, password: string): Promise<LoginResult> {
    this.clearLegacyPasswordStorage();

    return this.writeMutex.run(async () => {
      try {
        // 1. Always discard any dead session & tokens before starting fresh login
        this.clearAuthState();

        // 2. Fetch fresh SesInfo + TokInfo without sending any stale cookie
        const sesRes = await this.transport.send({
          host: this.host,
          path: '/api/webserver/SesTokInfo',
          method: 'GET',
        });
        const sesDoc = parseHiLinkXml(sesRes.body);
        const sesInfo = xmlText(sesDoc, 'SesInfo') || sesRes.setCookie || '';
        const tokInfo = xmlText(sesDoc, 'TokInfo') || sesRes.tokens[0] || '';

        if (sesInfo) {
          this.setSession(sesInfo);
        }

        // 3. Query password_type using the newly obtained session
        let passwordType = 4;
        let loginToken = tokInfo;
        try {
          const stateRes = await this.transport.send({
            host: this.host,
            path: '/api/user/state-login',
            method: 'GET',
            cookie: this.session || undefined,
          });
          if (stateRes.setCookie && !this.session) {
            this.setSession(stateRes.setCookie);
          }
          const stateDoc = parseHiLinkXml(stateRes.body);
          const ptStr = xmlText(stateDoc, 'password_type');
          if (ptStr !== '') {
            const parsed = parseInt(ptStr, 10);
            if (!Number.isNaN(parsed)) passwordType = parsed;
          }
          if (!loginToken && stateRes.tokens.length > 0) {
            loginToken = stateRes.tokens[0];
          }
        } catch (err) {
          if (isRouterError(err) && (err.code === 'OFFLINE' || err.code === 'TIMEOUT')) {
            throw err;
          }
        }

        if (!loginToken) {
          throw new RouterError('TOKEN_INVALID', 'تعذر الحصول على رمز جلسة الدخول من الراوتر');
        }

        // 4. Hash password using the EXACT token we will transmit in __RequestVerificationToken
        const safeUser = username.trim() || 'admin';
        const hashedPassword = computeHiLinkPassword(safeUser, password, loginToken, passwordType);
        const xml =
          passwordType === 4
            ? `<?xml version="1.0" encoding="UTF-8"?><request><Username>${escapeXml(safeUser)}</Username><Password>${hashedPassword}</Password><password_type>4</password_type></request>`
            : `<?xml version="1.0" encoding="UTF-8"?><request><Username>${escapeXml(safeUser)}</Username><Password>${hashedPassword}</Password></request>`;

        // 5. Single-shot POST /api/user/login — NEVER retry 108006/108007!
        const loginRes = await this.transport.send({
          host: this.host,
          path: '/api/user/login',
          method: 'POST',
          body: xml,
          cookie: this.session || undefined,
          token: loginToken,
        });

        const loginDoc = parseHiLinkXml(loginRes.body);
        if (!isHiLinkOk(loginDoc)) {
          return {
            success: false,
            message: 'رفض الراوتر طلب تسجيل الدخول',
          };
        }

        // 6. Capture post-login session & tokens cleanly
        if (loginRes.setCookie) {
          this.setSession(loginRes.setCookie);
        }
        this.tokenQueue = [];
        if (loginRes.tokens.length > 0) {
          this.enqueueTokens(loginRes.tokens);
        } else {
          try {
            await this.fetchWebserverTokenLocked();
          } catch {
            // Token will be fetched lazily on first POST
          }
        }

        return {
          success: true,
          message: 'تم تسجيل الدخول إلى الراوتر بنجاح',
        };
      } catch (err) {
        if (isRouterError(err)) {
          return {
            success: false,
            message: err.message,
            code: err.hilinkCode ?? err.code,
          };
        }
        return {
          success: false,
          message: err instanceof Error ? err.message : 'تعذر الاتصال بالراوتر',
        };
      }
    });
  }

  async logout(): Promise<boolean> {
    this.clearLegacyPasswordStorage();
    await this.writeMutex.run(async () => {
      try {
        if (this.session) {
          let token = this.consumeQueuedToken();
          if (!token) {
            try {
              await this.fetchWebserverTokenLocked();
              token = this.consumeQueuedToken();
            } catch {
              // Ignore
            }
          }
          if (token) {
            await this.transport.send({
              host: this.host,
              path: '/api/user/logout',
              method: 'POST',
              body: '<?xml version="1.0" encoding="UTF-8"?><request><Logout>1</Logout></request>',
              cookie: this.session,
              token,
            });
          }
        }
      } catch {
        // Always clear local session even if router dropped connection
      } finally {
        this.emitAuthLost();
      }
    });
    return true;
  }

  async detectCapabilities(signal?: AbortSignal): Promise<RouterCapabilities> {
    const [deviceInfo, bands, status, antenna] = await Promise.all([
      this.getDeviceInfo(signal),
      this.getSupportedBands(signal).catch((err) => {
        if (isRouterError(err) && (err.code === 'OFFLINE' || err.code === 'TIMEOUT' || err.code === 'AUTH_REQUIRED')) {
          throw err;
        }
        return { supported4gHex: '7FFFFFFFFFFFFFFF', supported4gBands: [], access: '' };
      }),
      this.getStatus(signal).catch((err) => {
        if (isRouterError(err) && (err.code === 'OFFLINE' || err.code === 'TIMEOUT' || err.code === 'AUTH_REQUIRED')) {
          throw err;
        }
        return null;
      }),
      this.getAntennaType(signal).catch(() => null),
    ]);

    const modelName = deviceInfo.deviceName || deviceInfo.productFamily || 'Huawei Router';
    const upperModel = modelName.toUpperCase();
    const upperSupport = (deviceInfo.supportMode || '').toUpperCase();

    const supports5G =
      upperSupport.includes('5G') ||
      upperSupport.includes('NR') ||
      upperModel.includes('5G') ||
      /H112|H122|H138|H155|H158|MC801|CPE PRO/i.test(upperModel);

    const supportsBattery = Boolean(
      status && status.batteryPercent !== '' && !Number.isNaN(parseInt(status.batteryPercent, 10))
    );

    const supportsDualBandWifi =
      Boolean(deviceInfo.wifiMac1) ||
      /B525|B535|B618|B628|B715|B818|H112|H122|H138|H155|CPE/i.test(upperModel);

    const supports256Qam =
      supports5G || /B618|B628|B715|B818|E5788|H112|H122|H138|H155/i.test(upperModel);

    return {
      modelName,
      supports5G,
      supportsBattery,
      supportsDualBandWifi,
      supportsAntennaSwitch: antenna !== null,
      supported4gHex: bands.supported4gHex || '7FFFFFFFFFFFFFFF',
      maxDlModulation: supports256Qam ? '256QAM' : '64QAM',
    };
  }

  // ---------------------------------------------------------------------------
  // Telemetry & Info
  // ---------------------------------------------------------------------------

  async getStatus(signal?: AbortSignal): Promise<ConnectionStatus> {
    const doc = await this.getXml('/api/monitoring/status', signal);
    const currentNetworkType = parseIntSafe(xmlText(doc, 'CurrentNetworkType'), 0);
    const currentNetworkTypeEx = parseIntSafe(
      xmlText(doc, 'CurrentNetworkTypeEx'),
      currentNetworkType
    );

    return {
      connectionStatus: parseIntSafe(xmlText(doc, 'ConnectionStatus'), 0),
      signalStrength: parseIntSafe(xmlText(doc, 'SignalIcon') || xmlText(doc, 'SignalIconNr'), 0),
      currentNetworkType,
      currentNetworkTypeEx,
      roamingStatus: parseIntSafe(xmlText(doc, 'RoamingStatus'), 0),
      simStatus: parseIntSafe(xmlText(doc, 'SimStatus'), 0),
      wifiStatus: parseIntSafe(xmlText(doc, 'WifiStatus'), 0),
      currentWifiUser: parseIntSafe(xmlText(doc, 'CurrentWifiUser'), 0),
      totalWifiUser: parseIntSafe(xmlText(doc, 'TotalWifiUser'), 0),
      batteryStatus: xmlText(doc, 'BatteryStatus'),
      batteryLevel: xmlText(doc, 'BatteryLevel'),
      batteryPercent: xmlText(doc, 'BatteryPercent'),
      primaryDns: xmlText(doc, 'PrimaryDns') || undefined,
      secondaryDns: xmlText(doc, 'SecondaryDns') || undefined,
      endcStatus: xmlText(doc, 'EndcStatus') || undefined,
    };
  }

  async getSignal(signal?: AbortSignal): Promise<SignalInfo> {
    const doc = await this.getXml('/api/device/signal', signal);

    const plmn = xmlText(doc, 'plmn');
    const cellId = xmlText(doc, 'cell_id');
    const pciRaw = xmlText(doc, 'pci') || xmlText(doc, 'sc') || xmlText(doc, 'pcell_pci');
    const tacRaw = xmlText(doc, 'tac') || xmlText(doc, 'lac');
    const tower = decodeTowerCell(cellId, pciRaw, tacRaw, plmn);

    const dlmcsRaw = xmlText(doc, 'dl_mcs');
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

    const ulmcsRaw = xmlText(doc, 'ul_mcs')
      .replace(/^[^\d-]*/, '')
      .replace(/[^\d].*$/, '')
      .trim();
    const cqi0 = xmlText(doc, 'cqi0').replace('32639', '').trim();
    const cqi1 = xmlText(doc, 'cqi1').replace('32639', '').trim();

    const qamInfo0 = calcQam(dlmcs0);
    const qamInfo1 = calcQam(dlmcs1);
    const qamUl = calcQam(ulmcsRaw);

    const dlFreqKhz = parseInt(xmlText(doc, 'dlfrequency').replace(/kHz/i, ''), 10) || 0;
    const ulFreqKhz = parseInt(xmlText(doc, 'ulfrequency').replace(/kHz/i, ''), 10) || 0;
    let dlFreqMhz = dlFreqKhz > 0 ? `${(dlFreqKhz / 1000).toFixed(1)} MHz` : '';
    let ulFreqMhz = ulFreqKhz > 0 ? `${(ulFreqKhz / 1000).toFixed(1)} MHz` : '';

    const earfcn = xmlText(doc, 'earfcn') || xmlText(doc, 'arfcn');
    let band = xmlText(doc, 'band');
    if (earfcn) {
      const earfcnMatch = earfcn.match(/(\d+)/);
      const earfcnNum = earfcnMatch ? parseInt(earfcnMatch[1], 10) : NaN;
      if (!Number.isNaN(earfcnNum)) {
        const arfcnInfo = getArfcnDetails(earfcnNum);
        if (arfcnInfo) {
          if (!band || band === '0') band = arfcnInfo.band;
          if (!dlFreqMhz) dlFreqMhz = `${arfcnInfo.dlFreqMhz} MHz`;
          if (!ulFreqMhz && arfcnInfo.ulFreqMhz) ulFreqMhz = `${arfcnInfo.ulFreqMhz} MHz`;
        }
      }
    }

    const nrEarfcn = xmlText(doc, 'nrearfcn') || xmlText(doc, 'nr_earfcn');
    let nrBand = xmlText(doc, 'nrband') || xmlText(doc, 'nr_band');
    if (nrEarfcn) {
      const nrMatch = nrEarfcn.match(/(\d+)/);
      const nrNum = nrMatch ? parseInt(nrMatch[1], 10) : NaN;
      if (!Number.isNaN(nrNum)) {
        const nrInfo = getArfcnDetails(nrNum);
        if (nrInfo) {
          if (!nrBand) nrBand = nrInfo.band;
          if (!dlFreqMhz) dlFreqMhz = `${nrInfo.dlFreqMhz} MHz (5G)`;
        }
      }
    }

    const nrRsrp = parseOptionalInt(xmlText(doc, 'nrrsrp') || xmlText(doc, 'nr_rsrp'));
    const nrRsrq = parseOptionalInt(xmlText(doc, 'nrrsrq') || xmlText(doc, 'nr_rsrq'));
    const nrSinr = parseOptionalInt(xmlText(doc, 'nrsinr') || xmlText(doc, 'nr_sinr'));
    const nrTxPower = xmlText(doc, 'nrtxpower') || xmlText(doc, 'nr_txpower') || undefined;

    const rawTx = xmlText(doc, 'txpower');
    const txMatch = rawTx.match(/(-?\d+)/);
    const txpower = txMatch ? parseInt(txMatch[1], 10) : 0;
    const txDetail = rawTx
      .replace('PPusch:', 'Pusch: ')
      .replace('PPucch:', 'Pucch: ')
      .replace('PSrs:', 'Srs: ')
      .replace('PPrach:', 'Prach: ');

    const rscp = parseIntSafe(xmlText(doc, 'rscp'), 0);
    const ecio = parseIntSafe(xmlText(doc, 'ecio'), 0);
    const rsrp = parseIntSafe(xmlText(doc, 'rsrp'), 0);
    const modeTag = xmlText(doc, 'mode');

    // Note: Do NOT infer 4G+ from dlmcs1 (which is 2x2 MIMO codeword 1 on B525s-65a).
    // 4G+ CA is promoted by CurrentNetworkTypeEx === 1011 in appStore telemetry correlation.
    let networkType: SignalInfo['networkType'] = '';
    if (nrRsrp !== undefined) {
      networkType = '5G';
    } else if (band || earfcn || rsrp !== 0 || modeTag === '7') {
      networkType = '4G';
    } else if (rscp !== 0 || ecio !== 0 || modeTag === '2') {
      networkType = '3G';
    } else if (modeTag === '0') {
      networkType = '2G';
    }

    return {
      rssi: parseIntSafe(xmlText(doc, 'rssi'), 0),
      rsrp,
      rsrq: parseIntSafe(xmlText(doc, 'rsrq'), 0),
      sinr: parseIntSafe(xmlText(doc, 'sinr'), 0),
      rscp,
      ecio,
      txpower,
      cellId,
      pci: pciRaw,
      lac: xmlText(doc, 'lac') || tacRaw,
      tac: tacRaw,
      enodebId: tower.enodebId > 0 ? String(tower.enodebId) : '',
      shortCellId: tower.eci > 0 ? String(tower.sectorId) : '',
      plmn,
      band,
      dlBandwidth: xmlText(doc, 'dlbandwidth'),
      ulBandwidth: xmlText(doc, 'ulbandwidth'),
      networkType,
      arfcn: earfcn,
      dlMcs0: dlmcs0 || undefined,
      dlMcs1: dlmcs1 || undefined,
      ulMcs: ulmcsRaw || undefined,
      qam0: qamInfo0.qam,
      qam1: qamInfo1.qam,
      cqi0: cqi0 || undefined,
      cqi1: cqi1 || undefined,
      dlTbs0: qamInfo0.tbs,
      dlTbs1: qamInfo1.tbs,
      ulTbs: qamUl.tbs,
      txPowerDetail: txDetail || undefined,
      dlFreqMhz: dlFreqMhz || undefined,
      ulFreqMhz: ulFreqMhz || undefined,
      nrRsrp,
      nrRsrq,
      nrSinr,
      nrTxPower,
      nrBand: nrBand || undefined,
      nrEarfcn: nrEarfcn || undefined,
      nrDlBw: xmlText(doc, 'nrdlbandwidth') || xmlText(doc, 'nr_dlbandwidth') || undefined,
      nrUlBw: xmlText(doc, 'nrulbandwidth') || xmlText(doc, 'nr_ulbandwidth') || undefined,
      antennaStatus: xmlText(doc, 'antennastatus') || xmlText(doc, 'antenna_status') || undefined,
    };
  }

  async getDeviceInfo(signal?: AbortSignal): Promise<DeviceInfo> {
    const [infoDoc, bootDoc] = await Promise.all([
      this.getXml('/api/device/information', signal),
      this.getXml('/api/device/boot_time', signal).catch((err) => {
        if (isRouterError(err) && (err.code === 'OFFLINE' || err.code === 'TIMEOUT' || err.code === 'AUTH_REQUIRED')) {
          throw err;
        }
        return null;
      }),
    ]);

    let bootTime = '';
    if (bootDoc) {
      const rawBoot = xmlText(bootDoc, 'boot_time');
      if (rawBoot) {
        bootTime = rawBoot.replace(/\[/g, '').replace(/\]/g, '');
      }
    }

    return {
      deviceName: xmlText(infoDoc, 'DeviceName') || xmlText(infoDoc, 'ProductFamily') || 'Huawei Router',
      imei: xmlText(infoDoc, 'Imei'),
      imsi: xmlText(infoDoc, 'Imsi'),
      iccid: xmlText(infoDoc, 'Iccid'),
      serialNumber: xmlText(infoDoc, 'SerialNumber'),
      hardwareVersion: xmlText(infoDoc, 'HardwareVersion'),
      softwareVersion: xmlText(infoDoc, 'SoftwareVersion'),
      webUIVersion: xmlText(infoDoc, 'WebUIVersion'),
      macAddress1: xmlText(infoDoc, 'MacAddress1'),
      macAddress2: xmlText(infoDoc, 'MacAddress2'),
      wifiMac0:
        xmlText(infoDoc, 'WifiMacAddrWl0') ||
        xmlText(infoDoc, 'WifiMac0') ||
        xmlText(infoDoc, 'WifiMacAddress0'),
      wifiMac1:
        xmlText(infoDoc, 'WifiMacAddrWl1') ||
        xmlText(infoDoc, 'WifiMac1') ||
        xmlText(infoDoc, 'WifiMacAddress1'),
      supportMode: xmlText(infoDoc, 'supportmode'),
      productFamily: xmlText(infoDoc, 'ProductFamily'),
      classify: xmlText(infoDoc, 'Classify'),
      bootTime: bootTime || undefined,
      wanIpAddress: xmlText(infoDoc, 'WanIPAddress') || xmlText(infoDoc, 'SecondWanIPAddress') || undefined,
      primaryDns: xmlText(infoDoc, 'PrimaryDns') || undefined,
      secondaryDns: xmlText(infoDoc, 'SecondaryDns') || undefined,
    };
  }

  async getTrafficStats(signal?: AbortSignal): Promise<TrafficStats> {
    const doc = await this.getXml('/api/monitoring/traffic-statistics', signal);
    return {
      currentDownloadRate: parseIntSafe(xmlText(doc, 'CurrentDownloadRate'), 0),
      currentUploadRate: parseIntSafe(xmlText(doc, 'CurrentUploadRate'), 0),
      currentDownload: parseIntSafe(xmlText(doc, 'CurrentDownload'), 0),
      currentUpload: parseIntSafe(xmlText(doc, 'CurrentUpload'), 0),
      totalDownload: parseIntSafe(xmlText(doc, 'TotalDownload'), 0),
      totalUpload: parseIntSafe(xmlText(doc, 'TotalUpload'), 0),
      currentConnectTime: parseIntSafe(xmlText(doc, 'CurrentConnectTime'), 0),
      totalConnectTime: parseIntSafe(xmlText(doc, 'TotalConnectTime'), 0),
    };
  }

  async getMonthlyStats(signal?: AbortSignal): Promise<MonthlyTraffic> {
    const doc = await this.getXml('/api/monitoring/month_statistics', signal);
    return {
      currentMonthDownload: parseIntSafe(xmlText(doc, 'CurrentMonthDownload'), 0),
      currentMonthUpload: parseIntSafe(xmlText(doc, 'CurrentMonthUpload'), 0),
      monthDuration: parseIntSafe(xmlText(doc, 'MonthDuration'), 0),
      monthLastClearTime: xmlText(doc, 'MonthLastClearTime'),
      currentDayUsed: parseIntSafe(xmlText(doc, 'CurrentDayUsed'), 0),
      currentDayDuration: parseIntSafe(xmlText(doc, 'CurrentDayDuration'), 0),
    };
  }

  async getCurrentPlmn(signal?: AbortSignal): Promise<PlmnInfo> {
    const doc = await this.getXml('/api/net/current-plmn', signal);
    return {
      state: xmlText(doc, 'State'),
      fullName: xmlText(doc, 'FullName'),
      shortName: xmlText(doc, 'ShortName'),
      numeric: xmlText(doc, 'Numeric'),
      rat: xmlText(doc, 'Rat'),
    };
  }

  async getWanIp(signal?: AbortSignal): Promise<string> {
    const info = await this.getDeviceInfo(signal);
    return info.wanIpAddress || '';
  }

  async getDataSwitch(signal?: AbortSignal): Promise<boolean> {
    const doc = await this.getXml('/api/dialup/mobile-dataswitch', signal);
    return xmlText(doc, 'dataswitch') === '1';
  }

  // ---------------------------------------------------------------------------
  // Band & Network
  // ---------------------------------------------------------------------------

  async getNetMode(signal?: AbortSignal): Promise<NetModeInfo> {
    const doc = await this.getXml('/api/net/net-mode', signal);
    const networkOption = xmlText(doc, 'networkOption') || undefined;
    return {
      networkMode: xmlText(doc, 'NetworkMode'),
      networkBand: xmlText(doc, 'NetworkBand'),
      lteBand: xmlText(doc, 'LTEBand'),
      networkOption,
    };
  }

  async getSupportedBands(signal?: AbortSignal): Promise<SupportedBandsInfo> {
    const doc = await this.getXml('/api/net/net-mode-list', signal);
    const access = xmlText(doc, 'Access');

    // B525s-65a lists multiple <Value> entries inside <LTEBand> (one per band plus combined "All").
    // Compute the union / maximum valid bitmask instead of grabbing only the first <Value>!
    const lteBandContainer = doc.getElementsByTagName('LTEBand')[0];
    const valueNodes = lteBandContainer
      ? lteBandContainer.getElementsByTagName('Value')
      : doc.getElementsByTagName('Value');

    let combinedMask = BigInt(0);
    let maxVal = BigInt(0);
    let maxHex = '';

    for (let i = 0; i < valueNodes.length; i++) {
      const raw = valueNodes[i]?.textContent?.trim() || '';
      const clean = raw.replace(/^0x/i, '').toUpperCase();
      if (!clean || !/^[0-9A-F]+$/.test(clean)) continue;
      try {
        const val = BigInt(`0x${clean}`);
        if (val <= BigInt(0)) continue;
        // Exclude sentinel "All" masks with bit 62 set when computing real band union,
        // unless that's the only value provided.
        if (val > maxVal) {
          maxVal = val;
          maxHex = clean;
        }
        if (val < BigInt('0x7FFFFFFFFFFFFFFF')) {
          combinedMask |= val;
        }
      } catch {
        // Ignore unparseable entries
      }
    }

    const effectiveMask = combinedMask > BigInt(0) ? combinedMask : maxVal;
    const supported4gHex =
      combinedMask > BigInt(0) ? combinedMask.toString(16).toUpperCase() : maxHex;

    const supported4gBands: string[] = [];
    if (effectiveMask > BigInt(0) && effectiveMask < BigInt('0x7FFFFFFFFFFFFFFF')) {
      for (let bitIdx = 0; bitIdx < 90; bitIdx++) {
        if ((effectiveMask & (BigInt(1) << BigInt(bitIdx))) !== BigInt(0)) {
          supported4gBands.push(`B${bitIdx + 1}`);
        }
      }
    }

    return {
      supported4gHex,
      supported4gBands,
      access,
    };
  }

  async setNetMode(
    networkMode: string,
    networkBand: string,
    lteBand: string,
    networkOption?: string
  ): Promise<boolean> {
    const safeMode = escapeXml(networkMode || '03');
    const safeNetBand = escapeXml(networkBand || '3FFFFFFF');
    const safeLteBand = escapeXml(lteBand || '7FFFFFFFFFFFFFFF');

    let xml = `<?xml version="1.0" encoding="UTF-8"?><request><NetworkMode>${safeMode}</NetworkMode><NetworkBand>${safeNetBand}</NetworkBand><LTEBand>${safeLteBand}</LTEBand>`;
    // Only send <networkOption> when explicitly provided (5G routers); B525s-65a rejects it with 100005.
    if (networkOption !== undefined && networkOption.trim() !== '') {
      xml += `<networkOption>${escapeXml(networkOption.trim())}</networkOption>`;
    }
    xml += '</request>';

    const doc = await this.postXml('/api/net/net-mode', xml);
    return isHiLinkOk(doc);
  }

  async toggleData(enable: boolean): Promise<boolean> {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><request><dataswitch>${enable ? '1' : '0'}</dataswitch></request>`;
    const doc = await this.postXml('/api/dialup/mobile-dataswitch', xml);
    return isHiLinkOk(doc);
  }

  async refreshDataConnection(signal?: AbortSignal): Promise<ActionResult> {
    let disabled = false;
    try {
      const offOk = await this.toggleData(false);
      if (!offOk) {
        return { ok: false, error: 'تعذر إيقاف بيانات الجوال مؤقتاً' };
      }
      disabled = true;
      await delayAbortable(1500, signal);
      const onOk = await this.toggleData(true);
      disabled = false;
      return onOk
        ? { ok: true }
        : { ok: false, error: 'تعذر إعادة تشغيل بيانات الجوال' };
    } catch (err) {
      return toActionFailure(err, 'تعذر تجديد اتصال البيانات');
    } finally {
      if (disabled) {
        try {
          await this.toggleData(true);
        } catch {
          // Best-effort restore so user is never left disconnected
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Antenna (B525s-65a spec: 0=Auto, 1=Internal, 2=External)
  // ---------------------------------------------------------------------------

  async getAntennaType(signal?: AbortSignal): Promise<AntennaInfo | null> {
    let typeDoc: Document | null = null;
    let setTypeDoc: Document | null = null;

    try {
      typeDoc = await this.getXml('/api/device/antenna_type', signal);
    } catch (err) {
      if (isRouterError(err) && err.code === 'UNSUPPORTED') {
        typeDoc = null;
      } else {
        throw err;
      }
    }

    try {
      setTypeDoc = await this.getXml('/api/device/antenna_set_type', signal);
    } catch (err) {
      if (isRouterError(err) && err.code === 'UNSUPPORTED') {
        setTypeDoc = null;
      } else if (!typeDoc) {
        throw err;
      }
    }

    if (!typeDoc && !setTypeDoc) {
      return null;
    }

    const configuredRaw =
      (setTypeDoc ? xmlText(setTypeDoc, 'antennasettype') : '') ||
      (typeDoc ? xmlText(typeDoc, 'antenna_type') : '') ||
      '0';
    const parsedType = parseInt(configuredRaw, 10);
    const type: AntennaTypeCode =
      parsedType === 1 ? 1 : parsedType === 2 ? 2 : 0;

    const ant1 = typeDoc ? xmlText(typeDoc, 'antenna1type') : '';
    const ant2 = typeDoc ? xmlText(typeDoc, 'antenna2type') : '';
    const port1 = ant1 === '1' ? 'External' : ant1 === '0' ? 'Internal' : undefined;
    const port2 = ant2 === '1' ? 'External' : ant2 === '0' ? 'Internal' : undefined;

    let status = type === 1 ? 'Internal' : type === 2 ? 'External' : 'Auto';
    if (port1 && port2) {
      if (port1 === 'External' && port2 === 'External') status = 'External';
      else if (port1 === 'Internal' && port2 === 'Internal') status = 'Internal';
      else status = 'Mixed';
    }

    return {
      type,
      status,
      port1,
      port2,
    };
  }

  async setAntennaType(type: AntennaTypeCode): Promise<ActionResult> {
    const val = String(type);
    try {
      const xml = `<?xml version="1.0" encoding="UTF-8"?><request><antennasettype>${escapeXml(val)}</antennasettype></request>`;
      const doc = await this.postXml('/api/device/antenna_set_type', xml);
      if (isHiLinkOk(doc)) return { ok: true };
      return { ok: false, error: 'رفض الراوتر تغيير وضع الهوائي' };
    } catch (err) {
      if (isRouterError(err) && err.code === 'UNSUPPORTED') {
        try {
          const fallbackXml = `<?xml version="1.0" encoding="UTF-8"?><request><antenna_type>${escapeXml(val)}</antenna_type></request>`;
          const fallbackDoc = await this.postXml('/api/device/antenna_type', fallbackXml);
          return isHiLinkOk(fallbackDoc)
            ? { ok: true }
            : { ok: false, error: 'رفض الراوتر تغيير وضع الهوائي' };
        } catch (fallbackErr) {
          return toActionFailure(fallbackErr, 'تغيير الهوائي غير مدعوم على هذا الراوتر');
        }
      }
      return toActionFailure(err, 'تعذر تغيير وضع الهوائي');
    }
  }

  // ---------------------------------------------------------------------------
  // Wi-Fi Settings (Strict — ZERO mock pre-seeding, read-modify-write XML)
  // ---------------------------------------------------------------------------

  private parseMultiSsidElement(node: Element, fallbackIdx: number): WlanBandSettings {
    const idxRaw = directChildText(node, 'Index');
    const index = idxRaw !== '' ? parseInt(idxRaw, 10) : fallbackIdx;
    const freqRaw = directChildText(node, 'WifiFrequency');
    const idRaw = directChildText(node, 'ID');
    const ssidName = directChildText(node, 'WifiSsid') || directChildText(node, 'Ssid');

    // TR-069 Radio ID takes strict precedence (`Radio.1.` = 2.4GHz, `Radio.2.` = 5GHz)
    // because dual-band B525s-65a lists Radio.1.Ssid.2 (secondary 2.4GHz) at Index 1!
    let is5G = false;
    if (/radio\.2\b/i.test(idRaw)) {
      is5G = true;
    } else if (/radio\.1\b/i.test(idRaw)) {
      is5G = false;
    } else {
      is5G =
        freqRaw.includes('5') ||
        index === 1 ||
        idRaw.endsWith('.2') ||
        (freqRaw === '' && ssidName.toUpperCase().includes('5G'));
    }

    const channel = directChildText(node, 'WifiChannel') || '0';

    return {
      index: Number.isNaN(index) ? fallbackIdx : index,
      frequency: is5G ? '5GHz' : '2.4GHz',
      enabled:
        directChildText(node, 'WifiEnable') === '1' || directChildText(node, 'WifiStatus') === '1',
      ssid: ssidName,
      hideSsid:
        directChildText(node, 'WifiHide') === '1' ||
        directChildText(node, 'WifiBroadcast') === '1',
      channel,
      autoChannel: channel === '0' || directChildText(node, 'WifiAutoChannel') === '1',
      bandwidth: directChildText(node, 'WifiBandwidth'),
      authMode: directChildText(node, 'WifiAuthmode'),
      wpaEncryption: directChildText(node, 'WifiWpaencryptionmodes'),
      wpaPsk: directChildText(node, 'WifiWpaPsk'),
      wifiMode: directChildText(node, 'WifiMode') || undefined,
      txPower: directChildText(node, 'WifiTxPwr') || undefined,
      isolated: directChildText(node, 'WifiIsolated') === '1',
    };
  }

  private pickPrimarySsidEntry<T extends { node: Element; parsed: WlanBandSettings }>(
    entries: T[],
    targetFreq: WlanBandKey
  ): T | undefined {
    const byFreq = entries.filter((entry) => entry.parsed.frequency === targetFreq);
    if (byFreq.length === 0) return undefined;

    const nonGuest = byFreq.filter(
      (entry) => directChildText(entry.node, 'wifiisguestnetwork') !== '1'
    );
    const candidates = nonGuest.length > 0 ? nonGuest : byFreq;

    return (
      candidates.find((entry) => /\.Ssid\.1\.?$/i.test(directChildText(entry.node, 'ID'))) ??
      candidates[0]
    );
  }

  private async fetchRadioPowerStates(signal?: AbortSignal): Promise<{
    radio24Enabled: boolean | null;
    radio5Enabled: boolean | null;
    globalWifiStatus: boolean | null;
  }> {
    let radio24Enabled: boolean | null = null;
    let radio5Enabled: boolean | null = null;
    let globalWifiStatus: boolean | null = null;

    const [switchDoc, statusDoc] = await Promise.all([
      this.getXml('/api/wlan/status-switch-settings', signal).catch((err) => {
        if (isRouterError(err) && (err.code === 'UNSUPPORTED' || err.code === 'HILINK_ERROR')) {
          return null;
        }
        throw err;
      }),
      this.getXml('/api/monitoring/status', signal).catch((err) => {
        if (isRouterError(err) && (err.code === 'UNSUPPORTED' || err.code === 'HILINK_ERROR')) {
          return null;
        }
        throw err;
      }),
    ]);

    if (switchDoc) {
      const radioNodes = switchDoc.getElementsByTagName('radio');
      for (let i = 0; i < radioNodes.length; i++) {
        const radio = radioNodes[i];
        const rId = directChildText(radio, 'ID');
        const rIdx = directChildText(radio, 'index') || directChildText(radio, 'Index');
        const enableRaw =
          directChildText(radio, 'wifienable') || directChildText(radio, 'WifiEnable');
        if (enableRaw === '') continue;
        const enabled = enableRaw === '1';

        if (/radio\.2\b/i.test(rId) || (!rId && rIdx === '1')) {
          radio5Enabled = enabled;
        } else if (/radio\.1\b/i.test(rId) || (!rId && rIdx === '0')) {
          radio24Enabled = enabled;
        }
      }
    }

    if (statusDoc) {
      const wifiStatusRaw = xmlText(statusDoc, 'WifiStatus');
      if (wifiStatusRaw === '0') globalWifiStatus = false;
      else if (wifiStatusRaw === '1') globalWifiStatus = true;
    }

    return { radio24Enabled, radio5Enabled, globalWifiStatus };
  }

  async getWlanSettings(signal?: AbortSignal): Promise<WlanSettings> {
    const result: WlanSettings = {
      wifi24: null,
      wifi5: null,
      guestWifi: null,
    };

    let multiBasicDoc: Document | null = null;
    try {
      multiBasicDoc = await this.getXml('/api/wlan/multi-basic-settings', signal);
    } catch (err) {
      if (isRouterError(err) && err.code === 'UNSUPPORTED') {
        multiBasicDoc = null;
      } else {
        throw err;
      }
    }

    if (multiBasicDoc) {
      const ssidsContainer = multiBasicDoc.getElementsByTagName('Ssids')[0];
      const entries: Array<{ node: Element; parsed: WlanBandSettings }> = [];
      if (ssidsContainer) {
        for (let i = 0; i < ssidsContainer.children.length; i++) {
          const child = ssidsContainer.children[i];
          if (child.nodeName.toLowerCase() === 'ssid') {
            entries.push({ node: child, parsed: this.parseMultiSsidElement(child, i) });
          }
        }
      }

      const primary24 = this.pickPrimarySsidEntry(entries, '2.4GHz');
      const primary5 = this.pickPrimarySsidEntry(entries, '5GHz');
      if (primary24) result.wifi24 = primary24.parsed;
      if (primary5) result.wifi5 = primary5.parsed;

      // Enrich security + radio power states cleanly in parallel
      const [secDoc, radioStates] = await Promise.all([
        this.getXml('/api/wlan/multi-security-settings', signal).catch((err) => {
          if (
            isRouterError(err) &&
            (err.code === 'OFFLINE' || err.code === 'TIMEOUT' || err.code === 'AUTH_REQUIRED')
          ) {
            throw err;
          }
          return null;
        }),
        this.fetchRadioPowerStates(signal),
      ]);

      if (secDoc) {
        const secContainer = secDoc.getElementsByTagName('Ssids')[0] ?? secDoc.documentElement;
        let matchedChildSsids = false;
        if (secContainer) {
          for (let i = 0; i < secContainer.children.length; i++) {
            const child = secContainer.children[i];
            if (child.nodeName.toLowerCase() !== 'ssid') continue;
            matchedChildSsids = true;
            const idx = parseInt(directChildText(child, 'Index') || String(i), 10);
            const target =
              result.wifi5 && result.wifi5.index === idx
                ? result.wifi5
                : result.wifi24 && result.wifi24.index === idx
                  ? result.wifi24
                  : idx === 1
                    ? result.wifi5
                    : result.wifi24;
            if (!target) continue;
            const authMode = directChildText(child, 'WifiAuthmode');
            const wpaEnc = directChildText(child, 'WifiWpaencryptionmodes');
            const wpaPsk = directChildText(child, 'WifiWpaPsk');
            if (authMode) target.authMode = authMode;
            if (wpaEnc) target.wpaEncryption = wpaEnc;
            if (wpaPsk) target.wpaPsk = wpaPsk;
          }
        }

        // B525s-65a returns global channel/bandwidth/mode/isolate at root of multi-security-settings
        if (!matchedChildSsids && result.wifi24) {
          const rootChannel = xmlText(secDoc, 'WifiChannel');
          const rootBw = xmlText(secDoc, 'wifibandwidth');
          const rootMode = xmlText(secDoc, 'WifiMode');
          const rootIsolate = xmlText(secDoc, 'WifiIsolate');
          if (rootChannel) {
            result.wifi24.channel = rootChannel;
            result.wifi24.autoChannel = rootChannel === '0';
          }
          if (rootBw && !result.wifi24.bandwidth) result.wifi24.bandwidth = rootBw;
          if (rootMode && !result.wifi24.wifiMode) result.wifi24.wifiMode = rootMode;
          if (rootIsolate === '1') result.wifi24.isolated = true;
        }
      }

      if (result.wifi24) {
        if (radioStates.radio24Enabled !== null) {
          result.wifi24.enabled = radioStates.radio24Enabled && result.wifi24.enabled;
        } else if (radioStates.globalWifiStatus === false) {
          result.wifi24.enabled = false;
        }
      }

      if (result.wifi5) {
        if (radioStates.radio5Enabled !== null) {
          result.wifi5.enabled = radioStates.radio5Enabled && result.wifi5.enabled;
        } else if (radioStates.globalWifiStatus === false) {
          result.wifi5.enabled = false;
        }
      }

      return result;
    }

    // Fallback for single-band routers that only expose basic-settings + security-settings
    const [basicDoc, secDoc, radioStates] = await Promise.all([
      this.getXml('/api/wlan/basic-settings', signal),
      this.getXml('/api/wlan/security-settings', signal),
      this.fetchRadioPowerStates(signal),
    ]);

    const channel = xmlText(basicDoc, 'WifiChannel') || '0';
    let enabled = xmlText(basicDoc, 'WifiEnable') === '1' || xmlText(basicDoc, 'WifiStatus') === '1';
    if (radioStates.radio24Enabled !== null) {
      enabled = radioStates.radio24Enabled && enabled;
    } else if (radioStates.globalWifiStatus === false) {
      enabled = false;
    }

    result.wifi24 = {
      index: 0,
      frequency: '2.4GHz',
      enabled,
      ssid: xmlText(basicDoc, 'WifiSsid'),
      hideSsid: xmlText(basicDoc, 'WifiHide') === '1' || xmlText(basicDoc, 'WifiBroadcast') === '1',
      channel,
      autoChannel: channel === '0' || xmlText(basicDoc, 'WifiAutoChannel') === '1',
      bandwidth: xmlText(basicDoc, 'WifiBandwidth'),
      authMode: xmlText(secDoc, 'WifiAuthmode'),
      wpaEncryption: xmlText(secDoc, 'WifiWpaencryptionmodes'),
      wpaPsk: xmlText(secDoc, 'WifiWpaPsk'),
      wifiMode: xmlText(basicDoc, 'WifiMode') || undefined,
      txPower: xmlText(basicDoc, 'WifiTxPwr') || undefined,
      isolated: xmlText(basicDoc, 'WifiIsolated') === '1',
    };

    return result;
  }

  private async updateRadioPowerSwitch(band: WlanBandKey, enable: boolean): Promise<boolean> {
    let switchDoc: Document | null = null;
    try {
      switchDoc = await this.getXml('/api/wlan/status-switch-settings');
    } catch (err) {
      if (isRouterError(err) && (err.code === 'UNSUPPORTED' || err.code === 'HILINK_ERROR')) {
        return false;
      }
      throw err;
    }

    const radiosContainer = switchDoc.getElementsByTagName('radios')[0];
    const radioNodes = switchDoc.getElementsByTagName('radio');
    if (!radiosContainer || radioNodes.length === 0) {
      return false;
    }

    let matchedRadio: Element | null = null;
    for (let i = 0; i < radioNodes.length; i++) {
      const radio = radioNodes[i];
      const rId = directChildText(radio, 'ID');
      const rIdx = directChildText(radio, 'index') || directChildText(radio, 'Index');
      const is5G = /radio\.2\b/i.test(rId) || (!rId && rIdx === '1');
      const is24G = /radio\.1\b/i.test(rId) || (!rId && rIdx === '0');
      if ((band === '5GHz' && is5G) || (band === '2.4GHz' && is24G)) {
        matchedRadio = radio;
        break;
      }
    }

    if (!matchedRadio) {
      return false;
    }

    const tagName = hasDirectChild(matchedRadio, 'WifiEnable') ? 'WifiEnable' : 'wifienable';
    setDirectChildText(switchDoc, matchedRadio, tagName, enable ? '1' : '0');

    const serializedRadios = serializeXmlElement(radiosContainer);
    const xmlPayload = `<?xml version="1.0" encoding="UTF-8"?><request>${serializedRadios}</request>`;
    const postDoc = await this.postXml('/api/wlan/status-switch-settings', xmlPayload);
    return isHiLinkOk(postDoc);
  }

  async saveWlanBand(band: WlanBandKey, settings: Partial<WlanBandSettings>): Promise<ActionResult> {
    try {
      const hasOtherFieldChanges =
        settings.ssid !== undefined ||
        settings.hideSsid !== undefined ||
        settings.channel !== undefined ||
        settings.autoChannel !== undefined ||
        settings.bandwidth !== undefined ||
        settings.wifiMode !== undefined ||
        settings.txPower !== undefined ||
        settings.isolated !== undefined ||
        settings.authMode !== undefined ||
        settings.wpaEncryption !== undefined ||
        settings.wpaPsk !== undefined;

      let radioSwitchHandled = false;
      if (settings.enabled !== undefined) {
        radioSwitchHandled = await this.updateRadioPowerSwitch(band, settings.enabled);
        if (radioSwitchHandled && !hasOtherFieldChanges && settings.enabled === false) {
          return { ok: true };
        }
      }

      let multiDoc: Document | null = null;
      try {
        multiDoc = await this.getXml('/api/wlan/multi-basic-settings');
      } catch (err) {
        if (isRouterError(err) && err.code === 'UNSUPPORTED') {
          multiDoc = null;
        } else {
          throw err;
        }
      }

      if (multiDoc) {
        const ssidsContainer = multiDoc.getElementsByTagName('Ssids')[0];
        if (!ssidsContainer) {
          return { ok: false, error: 'تعذر قراءة قائمة شبكات Wi-Fi من الراوتر' };
        }

        const entries: Array<{ node: Element; parsed: WlanBandSettings }> = [];
        for (let i = 0; i < ssidsContainer.children.length; i++) {
          const child = ssidsContainer.children[i];
          if (child.nodeName.toLowerCase() === 'ssid') {
            entries.push({ node: child, parsed: this.parseMultiSsidElement(child, i) });
          }
        }

        const targetEntry = this.pickPrimarySsidEntry(entries, band);
        if (!targetEntry) {
          return { ok: false, error: `نطاق ${band} غير متاح على هذا الراوتر` };
        }

        const targetNode = targetEntry.node;

        if (radioSwitchHandled && !hasOtherFieldChanges && settings.enabled === true && targetEntry.parsed.enabled) {
          return { ok: true };
        }

        // Read-modify-write directly on the DOM node — never emits nested <Ssid><Ssid>!
        if (settings.enabled !== undefined) {
          setDirectChildText(multiDoc, targetNode, 'WifiEnable', settings.enabled ? '1' : '0');
        }
        if (settings.ssid !== undefined) {
          setDirectChildText(multiDoc, targetNode, 'WifiSsid', settings.ssid);
        }
        if (settings.hideSsid !== undefined) {
          const hideTag = hasDirectChild(targetNode, 'WifiBroadcast') ? 'WifiBroadcast' : 'WifiHide';
          setDirectChildText(multiDoc, targetNode, hideTag, settings.hideSsid ? '1' : '0');
        }
        if (settings.channel !== undefined || settings.autoChannel !== undefined) {
          const ch = settings.autoChannel
            ? '0'
            : settings.channel ?? directChildText(targetNode, 'WifiChannel') ?? '0';
          setDirectChildText(multiDoc, targetNode, 'WifiChannel', ch);
        }
        if (settings.bandwidth !== undefined) {
          setDirectChildText(multiDoc, targetNode, 'WifiBandwidth', settings.bandwidth);
        }
        if (settings.wifiMode !== undefined) {
          setDirectChildText(multiDoc, targetNode, 'WifiMode', settings.wifiMode);
        }
        if (settings.txPower !== undefined) {
          setDirectChildText(multiDoc, targetNode, 'WifiTxPwr', settings.txPower);
        }
        if (settings.isolated !== undefined) {
          setDirectChildText(multiDoc, targetNode, 'WifiIsolated', settings.isolated ? '1' : '0');
        }
        if (settings.authMode !== undefined) {
          setDirectChildText(multiDoc, targetNode, 'WifiAuthmode', settings.authMode);
        }
        if (settings.wpaEncryption !== undefined) {
          setDirectChildText(multiDoc, targetNode, 'WifiWpaencryptionmodes', settings.wpaEncryption);
        }
        if (settings.wpaPsk !== undefined) {
          setDirectChildText(multiDoc, targetNode, 'WifiWpaPsk', settings.wpaPsk);
        }

        const serializedSsids = serializeXmlElement(ssidsContainer);
        const xmlPayload = `<?xml version="1.0" encoding="UTF-8"?><request>${serializedSsids}<WifiRestart>1</WifiRestart></request>`;

        const postDoc = await this.postXml('/api/wlan/multi-basic-settings', xmlPayload);
        if (!isHiLinkOk(postDoc)) {
          return { ok: false, error: 'رفض الراوتر حفظ إعدادات Wi-Fi' };
        }
        return { ok: true };
      }

      // Single-band fallback (2.4GHz only)
      if (band !== '2.4GHz') {
        return { ok: false, error: 'نطاق 5GHz غير مدعوم على هذا الراوتر' };
      }

      const [basicDoc, secDoc] = await Promise.all([
        this.getXml('/api/wlan/basic-settings'),
        this.getXml('/api/wlan/security-settings'),
      ]);

      const basicXml = `<?xml version="1.0" encoding="UTF-8"?><request>
<WifiSsid>${escapeXml(settings.ssid ?? xmlText(basicDoc, 'WifiSsid'))}</WifiSsid>
<WifiEnable>${(settings.enabled ?? xmlText(basicDoc, 'WifiEnable') === '1') ? '1' : '0'}</WifiEnable>
<WifiHide>${(settings.hideSsid ?? xmlText(basicDoc, 'WifiHide') === '1') ? '1' : '0'}</WifiHide>
<WifiChannel>${escapeXml(settings.autoChannel ? '0' : settings.channel ?? xmlText(basicDoc, 'WifiChannel') ?? '0')}</WifiChannel>
<WifiAutoChannel>${(settings.autoChannel ?? xmlText(basicDoc, 'WifiAutoChannel') === '1') ? '1' : '0'}</WifiAutoChannel>
<WifiBandwidth>${escapeXml(settings.bandwidth ?? xmlText(basicDoc, 'WifiBandwidth') ?? '20/40')}</WifiBandwidth>
<WifiMode>${escapeXml(settings.wifiMode ?? xmlText(basicDoc, 'WifiMode') ?? 'b/g/n')}</WifiMode>
<WifiTxPwr>${escapeXml(settings.txPower ?? xmlText(basicDoc, 'WifiTxPwr') ?? '100')}</WifiTxPwr>
<WifiIsolated>${(settings.isolated ?? xmlText(basicDoc, 'WifiIsolated') === '1') ? '1' : '0'}</WifiIsolated>
<WifiRestart>1</WifiRestart>
</request>`;

      const secXml = `<?xml version="1.0" encoding="UTF-8"?><request>
<WifiAuthmode>${escapeXml(settings.authMode ?? xmlText(secDoc, 'WifiAuthmode') ?? 'WPA2-PSK')}</WifiAuthmode>
<WifiBasicencryptionmodes>NONE</WifiBasicencryptionmodes>
<WifiWpaencryptionmodes>${escapeXml(settings.wpaEncryption ?? xmlText(secDoc, 'WifiWpaencryptionmodes') ?? 'AES')}</WifiWpaencryptionmodes>
<WifiWpaPsk>${escapeXml(settings.wpaPsk ?? xmlText(secDoc, 'WifiWpaPsk'))}</WifiWpaPsk>
<WifiWepKeyIndex>1</WifiWepKeyIndex>
</request>`;

      if (settings.wpaPsk !== undefined || settings.authMode !== undefined || settings.wpaEncryption !== undefined) {
        const secRes = await this.postXml('/api/wlan/security-settings', secXml);
        if (!isHiLinkOk(secRes)) {
          return { ok: false, error: 'رفض الراوتر تحديث كلمة مرور Wi-Fi' };
        }
      }

      const basicRes = await this.postXml('/api/wlan/basic-settings', basicXml);
      if (!isHiLinkOk(basicRes)) {
        return { ok: false, error: 'رفض الراوتر تحديث إعدادات Wi-Fi الأساسية' };
      }

      return { ok: true };
    } catch (err) {
      return toActionFailure(err, 'تعذر حفظ إعدادات Wi-Fi');
    }
  }

  // ---------------------------------------------------------------------------
  // Connected Devices & MAC Filter (Real /api/wlan/mac-filter policy=2 Blacklist)
  // ---------------------------------------------------------------------------

  async getConnectedDevices(signal?: AbortSignal): Promise<ConnectedDevice[]> {
    const devices: ConnectedDevice[] = [];
    const seenMacs = new Set<string>();

    const [wlanDoc, lanDoc] = await Promise.all([
      this.getXml('/api/wlan/host-list', signal).catch((err) => {
        if (isRouterError(err) && err.code === 'UNSUPPORTED') return null;
        throw err;
      }),
      this.getXml('/api/lan/HostInfo', signal).catch((err) => {
        if (isRouterError(err) && (err.code === 'UNSUPPORTED' || err.code === 'HILINK_ERROR')) {
          return null;
        }
        throw err;
      }),
    ]);

    if (wlanDoc) {
      const hosts = wlanDoc.getElementsByTagName('Host');
      for (let i = 0; i < hosts.length; i++) {
        const host = hosts[i];
        const mac = normalizeMac(directChildText(host, 'MacAddress'));
        if (!mac || seenMacs.has(mac)) continue;
        seenMacs.add(mac);

        const hostName = directChildText(host, 'HostName');
        const ip = pickIpv4(directChildText(host, 'IpAddress'));
        const associatedTime = directChildText(host, 'AssociatedTime');
        const ssid = directChildText(host, 'AssociatedSsid');
        const iface = directChildText(host, 'InterfaceType');
        const freq = directChildText(host, 'RadioFrequency');

        let connectionType: ConnectedDevice['connectionType'] = '2.4GHz';
        if (ssid.toUpperCase().includes('5G') || iface.includes('5G') || freq.includes('5')) {
          connectionType = '5GHz';
        } else if (
          ssid.toUpperCase() === 'LAN' ||
          iface.toLowerCase().includes('eth') ||
          iface.toLowerCase().includes('lan')
        ) {
          connectionType = 'LAN';
        }

        const vendorInfo = resolveMacVendor(mac, hostName);
        devices.push({
          macAddress: mac,
          ipAddress: ip,
          hostName: hostName || vendorInfo.label,
          customName: getCustomDeviceName(mac) || undefined,
          associatedTime,
          associatedSsid: ssid || (connectionType === '5GHz' ? 'Wi-Fi 5GHz' : 'Wi-Fi 2.4GHz'),
          connectionType,
          vendor: vendorInfo.vendor,
          deviceType: vendorInfo.deviceType,
          isRandomizedMac: vendorInfo.isRandomized,
        });
      }
    }

    if (lanDoc) {
      const hosts = lanDoc.getElementsByTagName('Host');
      for (let i = 0; i < hosts.length; i++) {
        const host = hosts[i];
        const activeTag = directChildText(host, 'Active');
        if (activeTag !== '' && activeTag !== '1') continue;

        const mac = normalizeMac(directChildText(host, 'MacAddress'));
        if (!mac || seenMacs.has(mac)) continue;
        seenMacs.add(mac);

        const iface = directChildText(host, 'InterfaceType');
        const isEth = !iface || iface.toLowerCase().includes('eth') || iface.toLowerCase().includes('lan');
        const connectionType: ConnectedDevice['connectionType'] = isEth
          ? 'LAN'
          : iface.includes('5G')
            ? '5GHz'
            : '2.4GHz';

        const hostName = directChildText(host, 'HostName');
        const ip = pickIpv4(directChildText(host, 'IpAddress'));
        const vendorInfo = resolveMacVendor(mac, hostName);

        devices.push({
          macAddress: mac,
          ipAddress: ip,
          hostName: hostName || vendorInfo.label,
          customName: getCustomDeviceName(mac) || undefined,
          associatedTime: directChildText(host, 'LeaseTime') || '-',
          associatedSsid: isEth ? 'LAN' : iface,
          connectionType,
          vendor: vendorInfo.vendor,
          deviceType: vendorInfo.deviceType,
          isRandomizedMac: vendorInfo.isRandomized,
        });
      }
    }

    return devices;
  }

  async getMacFilter(signal?: AbortSignal): Promise<MacFilterSettings> {
    let doc: Document | null = null;
    try {
      doc = await this.getXml('/api/wlan/mac-filter', signal);
    } catch (err) {
      if (isRouterError(err) && (err.code === 'UNSUPPORTED' || err.code === 'HILINK_ERROR')) {
        try {
          doc = await this.getXml('/api/wlan/multi-macfilter-settings', signal);
        } catch (fallbackErr) {
          if (
            isRouterError(fallbackErr) &&
            (fallbackErr.code === 'UNSUPPORTED' || fallbackErr.code === 'HILINK_ERROR')
          ) {
            return { policy: 0, macList: [] };
          }
          throw fallbackErr;
        }
      } else {
        throw err;
      }
    }

    const policyRaw = parseIntSafe(xmlText(doc, 'policy') || xmlText(doc, 'WifiMacFilterStatus'), 0);
    const policy: 0 | 1 | 2 = policyRaw === 1 ? 1 : policyRaw === 2 ? 2 : 0;

    const macSet = new Set<string>();
    for (let i = 0; i < 10; i++) {
      const nodes = doc.getElementsByTagName(`WifiMacFilterMac${i}`);
      for (let j = 0; j < nodes.length; j++) {
        const val = normalizeMac(nodes[j]?.textContent || '');
        if (val) macSet.add(val);
      }
    }
    const extraMacNodes = doc.getElementsByTagName('mac_address');
    for (let i = 0; i < extraMacNodes.length; i++) {
      const val = normalizeMac(extraMacNodes[i]?.textContent || '');
      if (val) macSet.add(val);
    }

    return {
      policy,
      macList: Array.from(macSet),
    };
  }

  private async saveMacFilter(policy: 0 | 1 | 2, macList: string[]): Promise<ActionResult> {
    const cleanList = Array.from(new Set(macList.map(normalizeMac).filter(Boolean))).slice(0, 10);
    let slotsXml = '';
    for (let i = 0; i < 10; i++) {
      const val = cleanList[i] ?? '';
      slotsXml += `<WifiMacFilterMac${i}>${escapeXml(val)}</WifiMacFilterMac${i}>`;
    }
    const xml = `<?xml version="1.0" encoding="UTF-8"?><request><policy>${policy}</policy>${slotsXml}</request>`;
    const doc = await this.postXml('/api/wlan/mac-filter', xml);
    return isHiLinkOk(doc)
      ? { ok: true }
      : { ok: false, error: 'رفض الراوتر تحديث قائمة فلترة عناوين MAC' };
  }

  async blockDevice(mac: string): Promise<ActionResult> {
    const target = normalizeMac(mac);
    if (!target) {
      return { ok: false, error: 'عنوان MAC غير صالح' };
    }
    try {
      const current = await this.getMacFilter();
      if (current.macList.length >= 10 && !current.macList.includes(target)) {
        return { ok: false, error: 'وصلت قائمة الحظر إلى الحد الأقصى (10 أجهزة)' };
      }
      const nextList = current.macList.includes(target)
        ? current.macList
        : [...current.macList, target];
      // policy = 2 is Blacklist in Huawei HiLink
      return await this.saveMacFilter(2, nextList);
    } catch (err) {
      return toActionFailure(err, 'تعذر حظر الجهاز');
    }
  }

  async unblockDevice(mac: string): Promise<ActionResult> {
    const target = normalizeMac(mac);
    if (!target) {
      return { ok: false, error: 'عنوان MAC غير صالح' };
    }
    try {
      const current = await this.getMacFilter();
      const nextList = current.macList.filter((m) => normalizeMac(m) !== target);
      const nextPolicy: 0 | 1 | 2 = nextList.length === 0 ? 0 : current.policy === 1 ? 1 : 2;
      return await this.saveMacFilter(nextPolicy, nextList);
    } catch (err) {
      return toActionFailure(err, 'تعذر إلغاء حظر الجهاز');
    }
  }

  // ---------------------------------------------------------------------------
  // SMS & USSD (Clean single-POST — NO retry storm)
  // ---------------------------------------------------------------------------

  async getSmsCount(signal?: AbortSignal): Promise<SmsCount> {
    const doc = await this.getXml('/api/sms/sms-count', signal);
    return {
      localUnread: parseIntSafe(xmlText(doc, 'LocalUnread'), 0),
      localInbox: parseIntSafe(xmlText(doc, 'LocalInbox'), 0),
      localOutbox: parseIntSafe(xmlText(doc, 'LocalOutbox'), 0),
      localDraft: parseIntSafe(xmlText(doc, 'LocalDraft'), 0),
      localDeleted: parseIntSafe(xmlText(doc, 'LocalDeleted'), 0),
      simUnread: parseIntSafe(xmlText(doc, 'SimUnread'), 0),
      simInbox: parseIntSafe(xmlText(doc, 'SimInbox'), 0),
      simOutbox: parseIntSafe(xmlText(doc, 'SimOutbox'), 0),
      simDraft: parseIntSafe(xmlText(doc, 'SimDraft'), 0),
      localMax: parseIntSafe(xmlText(doc, 'LocalMax'), 500),
      simMax: parseIntSafe(xmlText(doc, 'SimMax'), 50),
    };
  }

  async getSmsList(
    boxType: SmsBoxType,
    page = 1,
    count = 20,
    signal?: AbortSignal
  ): Promise<SmsMessage[]> {
    const safePage = Math.max(1, Math.floor(page));
    const safeCount = Math.min(Math.max(1, Math.floor(count)), 20);
    const xml = `<?xml version="1.0" encoding="UTF-8"?><request><PageIndex>${safePage}</PageIndex><ReadCount>${safeCount}</ReadCount><BoxType>${boxType}</BoxType><SortType>0</SortType><Ascending>0</Ascending><UnreadPreferred>0</UnreadPreferred></request>`;

    const doc = await this.postXml('/api/sms/sms-list', xml, { signal });
    const container =
      doc.getElementsByTagName('Messages')[0] ?? doc.getElementsByTagName('messages')[0];
    if (!container) return [];

    const messages: SmsMessage[] = [];
    for (let i = 0; i < container.children.length; i++) {
      const node = container.children[i];
      if (node.nodeName.toLowerCase() !== 'message') continue;

      const index = directChildText(node, 'Index');
      const phone = directChildText(node, 'Phone') || directChildText(node, 'Sender');
      const rawContent = directChildText(node, 'Content') || directChildText(node, 'Text');
      const date = directChildText(node, 'Date');

      if (!index && !phone && !rawContent) continue;

      messages.push({
        index: index || String(i + 1),
        phone,
        content: decodeUcs2OrText(rawContent),
        date,
        type: parseIntSafe(directChildText(node, 'SmsType'), boxType),
        status: parseIntSafe(directChildText(node, 'Smstat'), 1),
      });
    }

    return messages;
  }

  async sendSms(phone: string, content: string): Promise<ActionResult> {
    const cleanPhone = phone.replace(/[^\d+]/g, '').trim();
    if (!cleanPhone) {
      return { ok: false, error: 'رقم الهاتف غير صالح' };
    }
    try {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const dateStr = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;

      const xml = `<?xml version="1.0" encoding="UTF-8"?><request><Index>-1</Index><Phones><Phone>${escapeXml(cleanPhone)}</Phone></Phones><Sca></Sca><Content>${escapeXml(content)}</Content><Length>${content.length}</Length><Reserved>1</Reserved><Date>${dateStr}</Date></request>`;
      const doc = await this.postXml('/api/sms/send-sms', xml);
      return isHiLinkOk(doc)
        ? { ok: true }
        : { ok: false, error: 'فشل إرسال الرسالة القصيرة' };
    } catch (err) {
      return toActionFailure(err, 'تعذر إرسال الرسالة القصيرة');
    }
  }

  async deleteSms(index: string): Promise<ActionResult> {
    try {
      const xml = `<?xml version="1.0" encoding="UTF-8"?><request><Index>${escapeXml(index)}</Index></request>`;
      const doc = await this.postXml('/api/sms/delete-sms', xml);
      return isHiLinkOk(doc)
        ? { ok: true }
        : { ok: false, error: 'فشل حذف الرسالة' };
    } catch (err) {
      return toActionFailure(err, 'تعذر حذف الرسالة');
    }
  }

  async markSmsRead(index: string): Promise<ActionResult> {
    try {
      const xml = `<?xml version="1.0" encoding="UTF-8"?><request><Index>${escapeXml(index)}</Index></request>`;
      const doc = await this.postXml('/api/sms/set-read', xml);
      return isHiLinkOk(doc)
        ? { ok: true }
        : { ok: false, error: 'فشل تحديد الرسالة كمقروءة' };
    } catch (err) {
      return toActionFailure(err, 'تعذر تحديث حالة الرسالة');
    }
  }

  async sendUssd(code: string, signal?: AbortSignal): Promise<UssdResponse> {
    const trimmed = code.trim();
    if (!trimmed) {
      return { ok: false, response: '', error: 'أدخل كود USSD صالح' };
    }
    try {
      const xml = `<?xml version="1.0" encoding="UTF-8"?><request><content>${escapeXml(trimmed)}</content><codeType>CodeTypeRequest</codeType><timeout></timeout></request>`;
      const sendDoc = await this.postXml('/api/ussd/send', xml, { signal, timeoutMs: 8000 });
      if (!isHiLinkOk(sendDoc)) {
        return { ok: false, response: '', error: 'رفض الراوتر تنفيذ كود USSD' };
      }

      for (let attempt = 0; attempt < 4; attempt++) {
        await delayAbortable(1500, signal);
        try {
          const getDoc = await this.getXml('/api/ussd/get', signal, 6000);
          const rawContent = xmlText(getDoc, 'content');
          if (rawContent) {
            return {
              ok: true,
              response: decodeUcs2OrText(rawContent),
            };
          }
        } catch (pollErr) {
          if (
            isRouterError(pollErr) &&
            (pollErr.code === 'OFFLINE' || pollErr.code === 'AUTH_REQUIRED')
          ) {
            throw pollErr;
          }
        }
      }

      return { ok: false, response: '', error: 'لم ترد الشبكة على كود USSD في الوقت المحدد' };
    } catch (err) {
      if (isRouterError(err)) {
        return {
          ok: false,
          response: '',
          error: err.message,
          code: err.hilinkCode ?? err.code,
        };
      }
      return {
        ok: false,
        response: '',
        error: err instanceof Error ? err.message : 'تعذر تنفيذ كود USSD',
      };
    }
  }

  // ---------------------------------------------------------------------------
  // Device Control
  // ---------------------------------------------------------------------------

  async reboot(): Promise<ActionResult> {
    try {
      const xml = '<?xml version="1.0" encoding="UTF-8"?><request><Control>1</Control></request>';
      const doc = await this.postXml('/api/device/control', xml);
      return isHiLinkOk(doc)
        ? { ok: true }
        : { ok: false, error: 'رفض الراوتر أمر إعادة التشغيل' };
    } catch (err) {
      return toActionFailure(err, 'تعذر إعادة تشغيل الراوتر');
    }
  }

  async shutdown(): Promise<ActionResult> {
    try {
      const xml = '<?xml version="1.0" encoding="UTF-8"?><request><Control>4</Control></request>';
      const doc = await this.postXml('/api/device/control', xml);
      return isHiLinkOk(doc)
        ? { ok: true }
        : { ok: false, error: 'رفض الراوتر أمر إيقاف التشغيل' };
    } catch (err) {
      return toActionFailure(err, 'تعذر إيقاف تشغيل الراوتر');
    }
  }

  async clearTrafficStats(): Promise<ActionResult> {
    try {
      const xml = '<?xml version="1.0" encoding="UTF-8"?><request><ClearTraffic>1</ClearTraffic></request>';
      const doc = await this.postXml('/api/monitoring/clear-traffic', xml);
      return isHiLinkOk(doc)
        ? { ok: true }
        : { ok: false, error: 'رفض الراوتر تصفير إحصائيات البيانات' };
    } catch (err) {
      return toActionFailure(err, 'تعذر تصفير إحصائيات البيانات');
    }
  }
}
