import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { base64Encode, computeHiLinkPassword, sha256Hex } from '../crypto/sha256';

function nodeSha256(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

function nodeBase64(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64');
}

describe('Pure-JS SHA-256 & Huawei HiLink password cryptography', () => {
  it('matches Node crypto.createHash("sha256") for standard & UTF-8 vectors', () => {
    const vectors = [
      '',
      'abc',
      'admin',
      'MyPass123',
      'مرحبا بالعالم — راوتر هواوي B525s-65a 🚀',
      'a'.repeat(55),
      'a'.repeat(56),
      'a'.repeat(64),
      'a'.repeat(130),
    ];

    for (const input of vectors) {
      expect(sha256Hex(input)).toBe(nodeSha256(input));
    }
  });

  it('encodes ASCII and multibyte UTF-8 Base64 identically to Node Buffer', () => {
    const vectors = ['', 'a', 'ab', 'abc', 'MyPass123', 'آسيا سيل 4G+ 📶'];
    for (const input of vectors) {
      expect(base64Encode(input)).toBe(nodeBase64(input));
    }
  });

  it('computes passwordType=4 per Huawei HiLink spec: base64(sha256(user + base64(sha256(pass)) + token))', () => {
    const user = 'admin';
    const pass = 'MyPass123';
    const token = 'tok123';

    const expected = nodeBase64(nodeSha256(user + nodeBase64(nodeSha256(pass)) + token));
    expect(computeHiLinkPassword(user, pass, token, 4)).toBe(expected);
  });

  it('computes passwordType=0 as base64(pass)', () => {
    expect(computeHiLinkPassword('admin', 'MyPass123', 'tok123', 0)).toBe(nodeBase64('MyPass123'));
  });
});
