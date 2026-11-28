import { describe, expect, it } from 'vitest';
import { matchIpSubnet, validateSubnetPattern } from '../../utils/ipHunterService';

describe('IP Subnet Hunter strict octet-boundary & CIDR matcher', () => {
  it('matches wildcard, trailing-dot, and CIDR patterns strictly on octet boundaries', () => {
    expect(matchIpSubnet('10.87.26.179', '10.87.*')).toBe(true);
    expect(matchIpSubnet('10.87.26.179', '10.87.')).toBe(true);
    expect(matchIpSubnet('10.87.26.179', '10.87')).toBe(true);
    expect(matchIpSubnet('10.87.26.179', '10.8')).toBe(false);
    expect(matchIpSubnet('10.87.26.179', '10.87.0.0/16')).toBe(true);
    expect(matchIpSubnet('10.88.1.1', '10.87.0.0/16')).toBe(false);
    expect(matchIpSubnet('10.87.26.179', '10.87.26.0/24')).toBe(true);
    expect(matchIpSubnet('10.87.27.179', '10.87.26.0/24')).toBe(false);
    expect(matchIpSubnet('not-an-ip', '10.87.*')).toBe(false);
  });

  it('validates well-formed patterns and rejects malformed ones', () => {
    for (const valid of ['10.87.*', '10.87.', '10.87', '10.87.26.179', '10.87.0.0/16', '192.168.8.1/32']) {
      expect(validateSubnetPattern(valid).valid).toBe(true);
    }

    for (const invalid of [
      '',
      '   ',
      '*.*.*.*',
      '999.1.1.1',
      '10.87.0.0/4',
      '10.87.0.0/33',
      '10.87.0.0/16/8',
      'abc.def',
      '10.87.1.2.3',
    ]) {
      expect(validateSubnetPattern(invalid).valid).toBe(false);
    }
  });
});
