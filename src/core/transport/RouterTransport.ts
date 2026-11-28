import { HuaweiNet, isNativeAndroid } from './nativeNet';

export type RouterErrorCode =
  | 'OFFLINE'
  | 'TIMEOUT'
  | 'AUTH_REQUIRED'
  | 'TOKEN_INVALID'
  | 'LOCKED_OUT'
  | 'WRONG_CREDENTIALS'
  | 'UNSUPPORTED'
  | 'HILINK_ERROR'
  | 'PARSE_ERROR';

export class RouterError extends Error {
  readonly code: RouterErrorCode;
  readonly hilinkCode?: string;
  readonly status?: number;

  constructor(
    code: RouterErrorCode,
    message: string,
    options?: { hilinkCode?: string; status?: number; cause?: unknown }
  ) {
    super(message);
    this.name = 'RouterError';
    this.code = code;
    this.hilinkCode = options?.hilinkCode;
    this.status = options?.status;
    if (options?.cause !== undefined) {
      (this as { cause?: unknown }).cause = options.cause;
    }
  }
}

export function isRouterError(err: unknown): err is RouterError {
  return err instanceof RouterError;
}

/**
 * Escapes XML special characters to prevent XML injection in HiLink payloads.
 */
export function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Case-insensitive tag value lookup inside a parsed XML Document or Element.
 */
export function xmlText(root: Document | Element | null | undefined, tag: string): string {
  if (!root) return '';
  let node = root.getElementsByTagName(tag)[0];
  if (!node) node = root.getElementsByTagName(tag.toLowerCase())[0];
  if (!node) node = root.getElementsByTagName(tag.toUpperCase())[0];
  return node?.textContent?.trim() ?? '';
}

/**
 * Extracts only `key=value` cookie pairs from raw or comma-joined Set-Cookie headers,
 * discarding cookie attributes (`Path`, `Domain`, `HttpOnly`, `Expires`, etc.).
 */
export function sanitizeCookieHeader(rawCookie: string): string {
  if (!rawCookie) return '';
  const pairs: string[] = [];
  const seen = new Set<string>();

  // Split comma-joined Set-Cookie headers while preserving Expires=Mon, 01 Jan ...
  const cookies = rawCookie.split(/,(?=[^;,=\s]+=)/);
  for (const cookieStr of cookies) {
    const firstPart = cookieStr.split(';')[0]?.trim() || '';
    if (!firstPart || !firstPart.includes('=')) continue;
    const eqIdx = firstPart.indexOf('=');
    const key = firstPart.slice(0, eqIdx).trim();
    const val = firstPart.slice(eqIdx + 1).trim();
    if (!key) continue;
    const lowerKey = key.toLowerCase();
    if (
      lowerKey === 'path' ||
      lowerKey === 'domain' ||
      lowerKey === 'expires' ||
      lowerKey === 'max-age' ||
      lowerKey === 'samesite' ||
      lowerKey === 'httponly' ||
      lowerKey === 'secure'
    ) {
      continue;
    }
    if (val.toLowerCase() === 'deleted') continue;
    if (!seen.has(lowerKey)) {
      seen.add(lowerKey);
      pairs.push(`${key}=${val}`);
    }
  }

  return pairs.join('; ');
}

function mapHiLinkErrorCode(hilinkCode: string): { code: RouterErrorCode; message: string } {
  switch (hilinkCode) {
    case '100003':
    case '125001':
      return { code: 'AUTH_REQUIRED', message: `مطلوب تسجيل الدخول للراوتر (${hilinkCode})` };
    case '125002':
    case '125003':
      return { code: 'TOKEN_INVALID', message: `انتهت صلاحية رمز التحقق CSRF (${hilinkCode})` };
    case '108006':
      return { code: 'WRONG_CREDENTIALS', message: 'اسم المستخدم أو كلمة المرور غير صحيحة (108006)' };
    case '108007':
      return {
        code: 'LOCKED_OUT',
        message: 'تم قفل الدخول مؤقتاً لتجاوز المحاولات المسموحة. انتظر دقيقتين (108007)',
      };
    case '108003':
      return { code: 'HILINK_ERROR', message: 'يوجد مستخدم آخر مسجل دخوله حالياً في الراوتر (108003)' };
    case '100002':
      return { code: 'UNSUPPORTED', message: `هذه الميزة غير مدعومة على هذا الراوتر (${hilinkCode})` };
    case '100005':
      return { code: 'HILINK_ERROR', message: `خطأ في صيغة الطلب المرسل للراوتر (${hilinkCode})` };
    default:
      return { code: 'HILINK_ERROR', message: `استجابة خطأ من الراوتر (${hilinkCode || 'unknown'})` };
  }
}

/**
 * Strictly parses a Huawei HiLink XML response.
 * - Throws `RouterError('PARSE_ERROR')` on empty body, HTML pages, or XML parser errors.
 * - Throws typed `RouterError` ONLY when the parsed XML root element is `<error>`.
 */
export function parseHiLinkXml(raw: string): Document {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) {
    throw new RouterError('PARSE_ERROR', 'استجابة فارغة من الراوتر');
  }

  const lowerStart = trimmed.slice(0, 64).toLowerCase();
  if (lowerStart.startsWith('<!doctype html') || lowerStart.startsWith('<html')) {
    throw new RouterError('PARSE_ERROR', 'استجابة HTML غير متوقعة بدلاً من XML');
  }

  if (typeof DOMParser === 'undefined') {
    throw new RouterError('PARSE_ERROR', 'DOMParser غير متوفر في بيئة التشغيل');
  }

  const doc = new DOMParser().parseFromString(trimmed, 'text/xml');
  if (doc.getElementsByTagName('parsererror').length > 0 || !doc.documentElement) {
    throw new RouterError('PARSE_ERROR', 'تعذر تحليل استجابة XML من الراوتر');
  }

  const rootTag = doc.documentElement.nodeName.toLowerCase();
  if (rootTag === 'error') {
    const hilinkCode = xmlText(doc, 'code') || 'UNKNOWN';
    const mapped = mapHiLinkErrorCode(hilinkCode);
    throw new RouterError(mapped.code, mapped.message, { hilinkCode });
  }

  return doc;
}

/**
 * Strict check that a HiLink XML document represents `<response>OK</response>`.
 */
export function isHiLinkOk(doc: Document): boolean {
  if (!doc.documentElement) return false;
  if (doc.documentElement.nodeName.toLowerCase() !== 'response') return false;
  return doc.documentElement.textContent?.trim() === 'OK';
}

export interface TransportRequest {
  host: string;
  path: string;
  method: 'GET' | 'POST';
  body?: string;
  cookie?: string;
  token?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface TransportResponse {
  status: number;
  body: string;
  setCookie?: string;
  tokens: string[];
}

export interface IRouterTransport {
  readonly kind: 'web-proxy' | 'android-native';
  send(request: TransportRequest): Promise<TransportResponse>;
}

const DEFAULT_TIMEOUT_MS = 5000;
const ANDROID_CONNECT_TIMEOUT_MS = 4000;
const ANDROID_READ_TIMEOUT_MS = 5000;

function collectTokens(...candidates: Array<string | null | undefined>): string[] {
  const result: string[] = [];
  for (const raw of candidates) {
    const t = raw?.trim();
    if (!t) continue;
    // Some Huawei firmware returns `#`-separated tokens in a single header
    for (const part of t.split('#')) {
      const clean = part.trim();
      if (clean && !result.includes(clean)) {
        result.push(clean);
      }
    }
  }
  return result;
}

/**
 * Browser/LAN transport communicating through the local Express/Vite reverse proxy (`/api/...`).
 */
export class WebProxyTransport implements IRouterTransport {
  readonly kind = 'web-proxy' as const;

  async send(request: TransportRequest): Promise<TransportResponse> {
    const timeoutMs = request.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const headers: Record<string, string> = {
      'x-router-host': request.host,
      'X-Requested-With': 'XMLHttpRequest',
    };

    if (request.method === 'POST') {
      headers['Content-Type'] = 'application/xml; charset=UTF-8';
    }
    if (request.cookie) {
      headers['x-router-cookie'] = request.cookie;
    }
    if (request.token) {
      headers['__RequestVerificationToken'] = request.token;
    }

    const controller = new AbortController();
    let timedOut = false;

    const onExternalAbort = () => controller.abort();
    if (request.signal) {
      if (request.signal.aborted) {
        throw new RouterError('OFFLINE', 'تم إلغاء الطلب');
      }
      request.signal.addEventListener('abort', onExternalAbort, { once: true });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetch(request.path, {
        method: request.method,
        headers,
        body: request.method === 'POST' ? request.body : undefined,
        signal: controller.signal,
        cache: 'no-store',
      });

      const body = await response.text();
      const setCookie = response.headers.get('x-router-set-cookie') ?? undefined;
      const tokens = collectTokens(
        response.headers.get('x-router-token'),
        response.headers.get('x-router-token-1'),
        response.headers.get('x-router-token-2'),
        response.headers.get('__RequestVerificationToken'),
        response.headers.get('__RequestVerificationTokenone'),
        response.headers.get('__RequestVerificationTokentwo')
      );

      if (response.status === 504) {
        throw new RouterError('TIMEOUT', 'انتهت مهلة الاتصال بالراوتر (504)', { status: 504 });
      }
      if (response.status === 502 || response.status === 503) {
        throw new RouterError('OFFLINE', `تعذر الوصول للراوتر (${response.status})`, {
          status: response.status,
        });
      }
      if (!response.ok) {
        throw new RouterError('HILINK_ERROR', `خطأ HTTP من الراوتر (${response.status})`, {
          status: response.status,
        });
      }

      return {
        status: response.status,
        body,
        setCookie,
        tokens,
      };
    } catch (err) {
      if (isRouterError(err)) throw err;
      if (timedOut) {
        throw new RouterError('TIMEOUT', 'انتهت مهلة الاتصال بالراوتر');
      }
      if (request.signal?.aborted) {
        throw new RouterError('OFFLINE', 'تم إلغاء الطلب', { cause: err });
      }
      throw new RouterError('OFFLINE', 'تعذر الاتصال بالراوتر عبر الخادم المحلي', { cause: err });
    } finally {
      clearTimeout(timer);
      if (request.signal) {
        request.signal.removeEventListener('abort', onExternalAbort);
      }
    }
  }
}

/**
 * Capacitor Android transport calling native `HuaweiNet.routerRequest` directly over LAN HTTP.
 * Never sends proxy headers (`x-router-*`) to the router's embedded HTTP server.
 */
export class AndroidNativeTransport implements IRouterTransport {
  readonly kind = 'android-native' as const;

  async send(request: TransportRequest): Promise<TransportResponse> {
    if (request.signal?.aborted) {
      throw new RouterError('OFFLINE', 'تم إلغاء الطلب');
    }

    const baseUrl = `http://${request.host}`;
    const fullUrl = request.path.startsWith('http') ? request.path : `${baseUrl}${request.path}`;

    const headers: Record<string, string> = {
      Origin: baseUrl,
      Referer: `${baseUrl}/html/home.html`,
      'X-Requested-With': 'XMLHttpRequest',
    };

    if (request.method === 'POST') {
      headers['Content-Type'] = 'application/xml; charset=UTF-8';
    }
    if (request.cookie) {
      headers['Cookie'] = request.cookie;
    }
    if (request.token) {
      headers['__RequestVerificationToken'] = request.token;
    }

    const readTimeoutMs = request.timeoutMs ?? ANDROID_READ_TIMEOUT_MS;

    try {
      const nativePromise = HuaweiNet.routerRequest({
        url: fullUrl,
        method: request.method,
        headers,
        body: request.method === 'POST' ? request.body : undefined,
        connectTimeoutMs: ANDROID_CONNECT_TIMEOUT_MS,
        readTimeoutMs,
      });

      const res = request.signal
        ? await new Promise<Awaited<typeof nativePromise>>((resolve, reject) => {
            const onAbort = () => reject(new RouterError('OFFLINE', 'تم إلغاء الطلب'));
            request.signal!.addEventListener('abort', onAbort, { once: true });
            nativePromise.then(
              (val) => {
                request.signal!.removeEventListener('abort', onAbort);
                resolve(val);
              },
              (err) => {
                request.signal!.removeEventListener('abort', onAbort);
                reject(err);
              }
            );
          })
        : await nativePromise;

      if (res.status === 504) {
        throw new RouterError('TIMEOUT', 'انتهت مهلة الاتصال بالراوتر', { status: 504 });
      }
      if (res.status <= 0 || res.status === 502 || res.status === 503) {
        throw new RouterError('OFFLINE', 'تعذر الوصول للراوتر على الشبكة المحلية', {
          status: res.status,
        });
      }
      if (res.status < 200 || res.status >= 300) {
        throw new RouterError('HILINK_ERROR', `خطأ HTTP من الراوتر (${res.status})`, {
          status: res.status,
        });
      }

      return {
        status: res.status,
        body: res.body ?? '',
        setCookie: res.setCookie,
        tokens: collectTokens(res.token, res.tokenOne, res.tokenTwo),
      };
    } catch (err) {
      if (isRouterError(err)) throw err;
      const errCode = (err as { code?: string } | null)?.code;
      const msg = err instanceof Error ? err.message : String(err);
      if (errCode === 'TIMEOUT' || /timeout|timed out|SocketTimeout/i.test(msg)) {
        throw new RouterError('TIMEOUT', 'انتهت مهلة الاتصال بالراوتر', { cause: err });
      }
      throw new RouterError('OFFLINE', 'تعذر الاتصال بالراوتر على الشبكة المحلية', { cause: err });
    }
  }
}

export function createDefaultTransport(): IRouterTransport {
  return isNativeAndroid() ? new AndroidNativeTransport() : new WebProxyTransport();
}
