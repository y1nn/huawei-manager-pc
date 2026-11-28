/**
 * Pure JavaScript SHA-256 and UTF-8 Base64 helpers for Huawei HiLink authentication.
 * Avoids `crypto.subtle` so router login works reliably over plain LAN HTTP and Android WebView.
 */

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function firstPrimes(count: number): number[] {
  const primes: number[] = [];
  let candidate = 2;
  while (primes.length < count) {
    let isPrime = true;
    const limit = Math.floor(Math.sqrt(candidate));
    for (let d = 2; d <= limit; d++) {
      if (candidate % d === 0) {
        isPrime = false;
        break;
      }
    }
    if (isPrime) primes.push(candidate);
    candidate++;
  }
  return primes;
}

function frac32(value: number): number {
  return Math.floor((value - Math.floor(value)) * 0x100000000) >>> 0;
}

const PRIMES_64 = firstPrimes(64);
const INITIAL_HASH = new Uint32Array(PRIMES_64.slice(0, 8).map((p) => frac32(Math.sqrt(p))));
const ROUND_CONSTANTS = new Uint32Array(PRIMES_64.map((p) => frac32(Math.cbrt(p))));

function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

function rotateRight(value: number, bits: number): number {
  return (value >>> bits) | (value << (32 - bits));
}

/**
 * Computes lowercase hexadecimal SHA-256 digest of a UTF-8 string.
 */
export function sha256Hex(input: string): string {
  const data = utf8ToBytes(input);
  const bitLen = data.length * 8;
  const totalLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(totalLen);
  padded.set(data);
  padded[data.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(totalLen - 8, highBits, false);
  view.setUint32(totalLen - 4, lowBits, false);

  let h0 = INITIAL_HASH[0];
  let h1 = INITIAL_HASH[1];
  let h2 = INITIAL_HASH[2];
  let h3 = INITIAL_HASH[3];
  let h4 = INITIAL_HASH[4];
  let h5 = INITIAL_HASH[5];
  let h6 = INITIAL_HASH[6];
  let h7 = INITIAL_HASH[7];

  const schedule = new Uint32Array(64);

  for (let offset = 0; offset < totalLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      schedule[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const prev15 = schedule[i - 15];
      const prev2 = schedule[i - 2];
      const s0 = rotateRight(prev15, 7) ^ rotateRight(prev15, 18) ^ (prev15 >>> 3);
      const s1 = rotateRight(prev2, 17) ^ rotateRight(prev2, 19) ^ (prev2 >>> 10);
      schedule[i] = (schedule[i - 16] + s0 + schedule[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const sum1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choose = (e & f) ^ (~e & g);
      const temp1 = (h + sum1 + choose + ROUND_CONSTANTS[i] + schedule[i]) >>> 0;
      const sum0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sum0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((word) => word.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * UTF-8 safe Base64 encoder without reliance on deprecated `unescape`.
 */
export function base64Encode(input: string): string {
  const bytes = utf8ToBytes(input);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const hasB1 = i + 1 < bytes.length;
    const hasB2 = i + 2 < bytes.length;
    const b1 = hasB1 ? bytes[i + 1] : 0;
    const b2 = hasB2 ? bytes[i + 2] : 0;

    const triple = (b0 << 16) | (b1 << 8) | b2;
    out += BASE64_ALPHABET[(triple >>> 18) & 0x3f];
    out += BASE64_ALPHABET[(triple >>> 12) & 0x3f];
    out += hasB1 ? BASE64_ALPHABET[(triple >>> 6) & 0x3f] : '=';
    out += hasB2 ? BASE64_ALPHABET[triple & 0x3f] : '=';
  }
  return out;
}

/**
 * Computes the Huawei HiLink password payload for `/api/user/login`.
 * - `passwordType === 4`: `base64(sha256Hex(username + base64(sha256Hex(password)) + token))`
 * - otherwise (`0`): `base64(password)`
 */
export function computeHiLinkPassword(
  username: string,
  password: string,
  token: string,
  passwordType: number
): string {
  if (passwordType === 4) {
    const passDigest = base64Encode(sha256Hex(password));
    return base64Encode(sha256Hex(username + passDigest + token));
  }
  return base64Encode(password);
}
