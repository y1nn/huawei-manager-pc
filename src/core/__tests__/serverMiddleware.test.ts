import { describe, expect, it } from 'vitest';
import { extractSessionCookie, isValidRouterHost } from '../../../server/proxyMiddleware';
import { isAllowedPingHost } from '../../../server/tcpPingMiddleware';

describe('Server security middleware (anti-SSRF router host & TCP ping allowlist)', () => {
  describe('isValidRouterHost', () => {
    it('allows RFC1918 private IPv4 addresses, loopback, and valid ports', () => {
      expect(isValidRouterHost('192.168.8.1')).toBe(true);
      expect(isValidRouterHost('10.0.0.1:8080')).toBe(true);
      expect(isValidRouterHost('172.16.0.1')).toBe(true);
      expect(isValidRouterHost('172.31.255.254:80')).toBe(true);
      expect(isValidRouterHost('127.0.0.1:3001')).toBe(true);
      expect(isValidRouterHost('localhost')).toBe(true);
    });

    it('rejects public IPs, external domains, and malformed host headers', () => {
      expect(isValidRouterHost('8.8.8.8')).toBe(false);
      expect(isValidRouterHost('evil.com')).toBe(false);
      expect(isValidRouterHost('169.254.169.254')).toBe(false);
      expect(isValidRouterHost('172.32.0.1')).toBe(false);
      expect(isValidRouterHost('192.168.8.1/admin')).toBe(false);
      expect(isValidRouterHost('192.168.08.1')).toBe(false);
      expect(isValidRouterHost('192.168.8.1:99999')).toBe(false);
      expect(isValidRouterHost('')).toBe(false);
    });
  });

  describe('isAllowedPingHost', () => {
    it('allows whitelisted EU/MENA/DNS cloud targets and private LAN/loopback hosts', () => {
      expect(isAllowedPingHost('dynamodb.eu-central-1.amazonaws.com')).toBe(true);
      expect(isAllowedPingHost('192.168.8.1')).toBe(true);
      expect(isAllowedPingHost('127.0.0.1')).toBe(true);
      expect(isAllowedPingHost('1.1.1.1')).toBe(true);
    });

    it('rejects arbitrary external hosts and link-local metadata endpoints', () => {
      expect(isAllowedPingHost('evil.example.com')).toBe(false);
      expect(isAllowedPingHost('169.254.169.254')).toBe(false);
      expect(isAllowedPingHost('dynamodb.eu-central-1.amazonaws.com:443')).toBe(false);
      expect(isAllowedPingHost('')).toBe(false);
    });
  });

  describe('extractSessionCookie', () => {
    it('extracts clean SessionID pair and ignores deleted sessions', () => {
      expect(extractSessionCookie('SessionID=xyz123; Path=/; HttpOnly')).toBe('SessionID=xyz123');
      expect(extractSessionCookie('SessionID=deleted; Path=/')).toBeNull();
    });
  });
});
