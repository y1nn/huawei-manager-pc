import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DemoRouterClient } from '../api/DemoRouterClient';
import { HiLinkRouterClient } from '../api/HiLinkRouterClient';
import {
  RouterError,
  WebProxyTransport,
  parseHiLinkXml,
  type IRouterTransport,
  type TransportRequest,
  type TransportResponse,
} from '../transport/RouterTransport';

// Minimal XML Element/Document/DOMParser shim for Vitest's pure Node environment.
interface XmlNodeShim {
  nodeName: string;
  children: XmlNodeShim[];
  textContent: string;
  appendChild(child: XmlNodeShim): XmlNodeShim;
  getElementsByTagName(tag: string): XmlNodeShim[];
}

function createXmlElement(nodeName: string): XmlNodeShim {
  const el: XmlNodeShim = {
    nodeName,
    children: [],
    textContent: '',
    appendChild(child: XmlNodeShim): XmlNodeShim {
      el.children.push(child);
      return child;
    },
    getElementsByTagName(tag: string): XmlNodeShim[] {
      const results: XmlNodeShim[] = [];
      const visit = (node: XmlNodeShim) => {
        for (const child of node.children) {
          if (child.nodeName === tag) {
            results.push(child);
          }
          visit(child);
        }
      };
      visit(el);
      return results;
    },
  };
  return el;
}

function decodeEntities(raw: string): string {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseSimpleXml(raw: string): {
  documentElement: XmlNodeShim | null;
  createElement(tag: string): XmlNodeShim;
  getElementsByTagName(tag: string): XmlNodeShim[];
} {
  const cleaned = raw.replace(/<\?xml[\s\S]*?\?>/gi, '').trim();
  const rootWrapper = createXmlElement('#document');
  const stack: XmlNodeShim[] = [rootWrapper];
  let parseFailed = false;

  const tokenRe = /<(\/)?([A-Za-z_][\w.-]*)([^>]*)>|([^<]+)/g;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(cleaned)) !== null) {
    const [, isClosing, tagName, rest, text] = match;
    if (text !== undefined) {
      const current = stack[stack.length - 1];
      if (current && current !== rootWrapper) {
        current.textContent += decodeEntities(text);
      }
      continue;
    }

    if (isClosing) {
      const popped = stack.pop();
      if (!popped || popped.nodeName !== tagName) {
        parseFailed = true;
        break;
      }
      const parent = stack[stack.length - 1];
      if (parent && parent !== rootWrapper) {
        parent.textContent += popped.textContent;
      }
      continue;
    }

    const el = createXmlElement(tagName);
    stack[stack.length - 1].children.push(el);
    const selfClosing = rest.trim().endsWith('/');
    if (!selfClosing) {
      stack.push(el);
    }
  }

  if (parseFailed || stack.length !== 1 || rootWrapper.children.length !== 1) {
    const errEl = createXmlElement('parsererror');
    const errRoot = createXmlElement('parsererror');
    errRoot.children.push(errEl);
    return {
      documentElement: errRoot,
      createElement: createXmlElement,
      getElementsByTagName: (t) => (t === 'parsererror' ? [errEl] : []),
    };
  }

  const docEl = rootWrapper.children[0];
  return {
    documentElement: docEl,
    createElement: createXmlElement,
    getElementsByTagName(tag: string): XmlNodeShim[] {
      const matches: XmlNodeShim[] = [];
      if (docEl.nodeName === tag) matches.push(docEl);
      matches.push(...docEl.getElementsByTagName(tag));
      return matches;
    },
  };
}

class NodeDomParserShim {
  parseFromString(str: string): Document {
    return parseSimpleXml(str) as unknown as Document;
  }
}

const originalDomParser = globalThis.DOMParser;

beforeAll(() => {
  if (typeof globalThis.DOMParser === 'undefined') {
    (globalThis as unknown as { DOMParser: typeof DOMParser }).DOMParser =
      NodeDomParserShim as unknown as typeof DOMParser;
  }
});

afterAll(() => {
  if (originalDomParser === undefined) {
    delete (globalThis as unknown as { DOMParser?: typeof DOMParser }).DOMParser;
  } else {
    globalThis.DOMParser = originalDomParser;
  }
});

describe('parseHiLinkXml', () => {
  it('does NOT falsely throw AUTH_REQUIRED when SMS <Content> contains "100003"', () => {
    const smsXml =
      '<?xml version="1.0" encoding="UTF-8"?><response><Messages><Message><Index>1</Index><Phone>Asiacell</Phone><Content>OTP 100003</Content></Message></Messages></response>';
    const doc = parseHiLinkXml(smsXml);
    expect(doc.documentElement.nodeName).toBe('response');
    expect(doc.getElementsByTagName('Content')[0]?.textContent).toBe('OTP 100003');
  });

  it('throws typed RouterError on <error><code>...</code></error> roots', () => {
    const cases: Array<[string, string]> = [
      ['100003', 'AUTH_REQUIRED'],
      ['108006', 'WRONG_CREDENTIALS'],
      ['108007', 'LOCKED_OUT'],
      ['125002', 'TOKEN_INVALID'],
    ];

    for (const [hilinkCode, expectedCode] of cases) {
      let caught: unknown;
      try {
        parseHiLinkXml(`<?xml version="1.0" encoding="UTF-8"?><error><code>${hilinkCode}</code><message></message></error>`);
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(RouterError);
      expect((caught as RouterError).code).toBe(expectedCode);
      expect((caught as RouterError).hilinkCode).toBe(hilinkCode);
    }
  });
});

describe('HiLinkRouterClient', () => {
  it('throws typed RouterError (OFFLINE, AUTH_REQUIRED, WRONG_CREDENTIALS, LOCKED_OUT) and NEVER falls back to mock data', async () => {
    const offlineTransport: IRouterTransport = {
      kind: 'web-proxy',
      async send() {
        throw new RouterError('OFFLINE', 'Router unreachable');
      },
    };
    const offlineClient = new HiLinkRouterClient('192.168.8.1', offlineTransport);
    await expect(offlineClient.getStatus()).rejects.toMatchObject({
      name: 'RouterError',
      code: 'OFFLINE',
    });

    let authLostCount = 0;
    const authTransport: IRouterTransport = {
      kind: 'web-proxy',
      async send() {
        return {
          status: 200,
          body: '<error><code>100003</code><message></message></error>',
          tokens: [],
        };
      },
    };
    const authClient = new HiLinkRouterClient('192.168.8.1', authTransport);
    authClient.onAuthLost(() => {
      authLostCount++;
    });
    await expect(authClient.getSignal()).rejects.toMatchObject({
      name: 'RouterError',
      code: 'AUTH_REQUIRED',
      hilinkCode: '100003',
    });
    expect(authLostCount).toBe(1);

    const makeErrorTransport = (code: string): IRouterTransport => ({
      kind: 'web-proxy',
      async send() {
        return {
          status: 200,
          body: `<error><code>${code}</code><message></message></error>`,
          tokens: [],
        };
      },
    });

    await expect(
      new HiLinkRouterClient('192.168.8.1', makeErrorTransport('108006')).getStatus()
    ).rejects.toMatchObject({ code: 'WRONG_CREDENTIALS', hilinkCode: '108006' });

    await expect(
      new HiLinkRouterClient('192.168.8.1', makeErrorTransport('108007')).getStatus()
    ).rejects.toMatchObject({ code: 'LOCKED_OUT', hilinkCode: '108007' });
  });

  it('collects token/tokenOne/tokenTwo and serializes concurrent POSTs via writeMutex without token collision', async () => {
    let activePosts = 0;
    let maxConcurrentPosts = 0;
    const postTokensUsed: string[] = [];

    const transport: IRouterTransport = {
      kind: 'web-proxy',
      async send(req: TransportRequest): Promise<TransportResponse> {
        if (req.path === '/api/monitoring/status' && req.method === 'GET') {
          return {
            status: 200,
            body: '<response><ConnectionStatus>901</ConnectionStatus><CurrentNetworkType>19</CurrentNetworkType><CurrentNetworkTypeEx>1011</CurrentNetworkTypeEx></response>',
            setCookie: 'SessionID=abc123; Path=/; HttpOnly',
            tokens: ['tok-main', 'tok-one', 'tok-two'],
          };
        }

        if (req.method === 'POST') {
          activePosts++;
          maxConcurrentPosts = Math.max(maxConcurrentPosts, activePosts);
          postTokensUsed.push(req.token ?? '');
          await new Promise((resolve) => setTimeout(resolve, 25));
          activePosts--;
          return {
            status: 200,
            body: '<response>OK</response>',
            tokens: [`tok-next-${postTokensUsed.length}`],
          };
        }

        throw new Error(`Unexpected request: ${req.method} ${req.path}`);
      },
    };

    const client = new HiLinkRouterClient('192.168.8.1', transport);
    // Prime session + 3 queued tokens from GET headers
    await client.getStatus();

    // Launch 3 concurrent POSTs
    const results = await Promise.all([
      client.toggleData(true),
      client.toggleData(false),
      client.setNetMode('03', '3FFFFFFF', '8000004'),
    ]);

    expect(results).toEqual([true, true, true]);
    expect(maxConcurrentPosts).toBe(1);
    expect(postTokensUsed).toEqual(['tok-main', 'tok-one', 'tok-two']);
  });

  it('WebProxyTransport extracts x-router-token, x-router-token-1, x-router-token-2 headers', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response('<response>OK</response>', {
        status: 200,
        headers: {
          'x-router-set-cookie': 'SessionID=sess99',
          'x-router-token': 'hdr-tok-0',
          'x-router-token-1': 'hdr-tok-1',
          'x-router-token-2': 'hdr-tok-2',
        },
      })) as typeof fetch;

    try {
      const transport = new WebProxyTransport();
      const res = await transport.send({
        host: '192.168.8.1',
        path: '/api/monitoring/status',
        method: 'GET',
      });
      expect(res.setCookie).toBe('SessionID=sess99');
      expect(res.tokens).toEqual(['hdr-tok-0', 'hdr-tok-1', 'hdr-tok-2']);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});

describe('DemoRouterClient isolation', () => {
  it('returns deterministic B525s-65a demo telemetry completely isolated from live state', async () => {
    const demoA = new DemoRouterClient('192.168.8.1');
    const demoB = new DemoRouterClient('192.168.8.1');

    const [caps, info, plmn, wanIp] = await Promise.all([
      demoA.detectCapabilities(),
      demoA.getDeviceInfo(),
      demoA.getCurrentPlmn(),
      demoA.getWanIp(),
    ]);

    expect(caps.supports5G).toBe(false);
    expect(caps.maxDlModulation).toBe('64QAM');
    expect(info.deviceName).toContain('B525s-65a');
    expect(plmn.numeric).toBe('41805');
    expect(wanIp).toBe('10.87.26.179');

    // Mutating demoA must not leak into demoB
    await demoA.toggleData(false);
    expect(await demoA.getDataSwitch()).toBe(false);
    expect(await demoB.getDataSwitch()).toBe(true);
  });
});

describe('B525s-65a Optus dual-band Wi-Fi radio & SSID resolution', () => {
  const OPTUS_MULTI_BASIC_XML = `<?xml version="1.0" encoding="UTF-8"?><response><Ssids>
    <Ssid><Index>0</Index><WifiBroadcast>0</WifiBroadcast><WifiAuthmode>WPA2-PSK</WifiAuthmode><ID>InternetGatewayDevice.X_Config.Wifi.Radio.1.Ssid.1.</ID><WifiEnable>1</WifiEnable><wifiisguestnetwork>0</wifiisguestnetwork><WifiSsid>Ali</WifiSsid><WifiWpaPsk>pass24</WifiWpaPsk><WifiWpaencryptionmodes>AES</WifiWpaencryptionmodes></Ssid>
    <Ssid><Index>1</Index><WifiBroadcast>0</WifiBroadcast><WifiAuthmode>WPA2-PSK</WifiAuthmode><ID>InternetGatewayDevice.X_Config.Wifi.Radio.1.Ssid.2.</ID><WifiEnable>0</WifiEnable><wifiisguestnetwork>0</wifiisguestnetwork><WifiSsid>Optus-4G-B525-5C42-1</WifiSsid><WifiWpaPsk>pass24_2</WifiWpaPsk><WifiWpaencryptionmodes>AES</WifiWpaencryptionmodes></Ssid>
    <Ssid><Index>2</Index><WifiBroadcast>1</WifiBroadcast><WifiAuthmode>WPA2-PSK</WifiAuthmode><ID>InternetGatewayDevice.X_Config.Wifi.Radio.2.Ssid.1.</ID><WifiEnable>1</WifiEnable><wifiisguestnetwork>0</wifiisguestnetwork><WifiSsid>5G</WifiSsid><WifiWpaPsk>pass5g</WifiWpaPsk><WifiWpaencryptionmodes>AES</WifiWpaencryptionmodes></Ssid>
  </Ssids></response>`;

  const OPTUS_MULTI_SEC_XML = `<?xml version="1.0" encoding="UTF-8"?><response><wifibandwidth>0</wifibandwidth><WifiMode>b/g/n</WifiMode><WifiIsolate>0</WifiIsolate><WifiEnable>1</WifiEnable><WifiChannel>6</WifiChannel></response>`;

  it('picks Radio.1.Ssid.1 (2.4GHz) & Radio.2.Ssid.1 (5GHz) and applies status-switch-settings radio power OFF', async () => {
    const transport: IRouterTransport = {
      kind: 'web-proxy',
      async send(req: TransportRequest): Promise<TransportResponse> {
        if (req.path === '/api/wlan/multi-basic-settings') {
          return { status: 200, body: OPTUS_MULTI_BASIC_XML, tokens: [] };
        }
        if (req.path === '/api/wlan/multi-security-settings') {
          return { status: 200, body: OPTUS_MULTI_SEC_XML, tokens: [] };
        }
        if (req.path === '/api/wlan/status-switch-settings') {
          return {
            status: 200,
            body: `<?xml version="1.0" encoding="UTF-8"?><response><radios>
              <radio><ID>InternetGatewayDevice.X_Config.Wifi.Radio.1.</ID><wifienable>0</wifienable><index>0</index></radio>
              <radio><ID>InternetGatewayDevice.X_Config.Wifi.Radio.2.</ID><wifienable>0</wifienable><index>1</index></radio>
            </radios></response>`,
            tokens: [],
          };
        }
        if (req.path === '/api/monitoring/status') {
          return {
            status: 200,
            body: '<?xml version="1.0" encoding="UTF-8"?><response><ConnectionStatus>901</ConnectionStatus><WifiStatus>0</WifiStatus></response>',
            tokens: [],
          };
        }
        throw new Error(`Unexpected: ${req.method} ${req.path}`);
      },
    };

    const client = new HiLinkRouterClient('192.168.7.1', transport);
    const wlan = await client.getWlanSettings();

    expect(wlan.wifi24?.ssid).toBe('Ali');
    expect(wlan.wifi24?.enabled).toBe(false);
    expect(wlan.wifi24?.channel).toBe('6');
    expect(wlan.wifi5?.ssid).toBe('5G');
    expect(wlan.wifi5?.enabled).toBe(false);
    expect(wlan.wifi5?.hideSsid).toBe(true);
  });

  it('falls back to /api/monitoring/status WifiStatus=0 when status-switch-settings is unsupported', async () => {
    const transport: IRouterTransport = {
      kind: 'web-proxy',
      async send(req: TransportRequest): Promise<TransportResponse> {
        if (req.path === '/api/wlan/multi-basic-settings') {
          return { status: 200, body: OPTUS_MULTI_BASIC_XML, tokens: [] };
        }
        if (req.path === '/api/wlan/multi-security-settings') {
          return { status: 200, body: OPTUS_MULTI_SEC_XML, tokens: [] };
        }
        if (req.path === '/api/wlan/status-switch-settings') {
          return {
            status: 200,
            body: '<?xml version="1.0" encoding="UTF-8"?><error><code>100002</code><message/></error>',
            tokens: [],
          };
        }
        if (req.path === '/api/monitoring/status') {
          return {
            status: 200,
            body: '<?xml version="1.0" encoding="UTF-8"?><response><ConnectionStatus>901</ConnectionStatus><WifiStatus>0</WifiStatus></response>',
            tokens: [],
          };
        }
        throw new Error(`Unexpected: ${req.method} ${req.path}`);
      },
    };

    const client = new HiLinkRouterClient('192.168.7.1', transport);
    const wlan = await client.getWlanSettings();

    expect(wlan.wifi24?.ssid).toBe('Ali');
    expect(wlan.wifi24?.enabled).toBe(false);
    expect(wlan.wifi5?.ssid).toBe('5G');
    expect(wlan.wifi5?.enabled).toBe(false);
  });

  it('updates Radio.1 wifienable via POST /api/wlan/status-switch-settings without touching Radio.2', async () => {
    let postedPath = '';
    let postedBody = '';

    const transport: IRouterTransport = {
      kind: 'web-proxy',
      async send(req: TransportRequest): Promise<TransportResponse> {
        if (req.path === '/api/wlan/status-switch-settings' && req.method === 'GET') {
          return {
            status: 200,
            body: `<?xml version="1.0" encoding="UTF-8"?><response><radios>
              <radio><ID>InternetGatewayDevice.X_Config.Wifi.Radio.1.</ID><wifienable>1</wifienable><index>0</index></radio>
              <radio><ID>InternetGatewayDevice.X_Config.Wifi.Radio.2.</ID><wifienable>1</wifienable><index>1</index></radio>
            </radios></response>`,
            tokens: ['tok-wifi-1'],
          };
        }
        if (req.path === '/api/wlan/status-switch-settings' && req.method === 'POST') {
          postedPath = req.path;
          postedBody = req.body ?? '';
          return { status: 200, body: '<response>OK</response>', tokens: ['tok-wifi-2'] };
        }
        throw new Error(`Unexpected: ${req.method} ${req.path}`);
      },
    };

    const client = new HiLinkRouterClient('192.168.7.1', transport);
    const res = await client.saveWlanBand('2.4GHz', { enabled: false });

    expect(res.ok).toBe(true);
    expect(postedPath).toBe('/api/wlan/status-switch-settings');
    expect(postedBody).toContain('<ID>InternetGatewayDevice.X_Config.Wifi.Radio.1.</ID><wifienable>0</wifienable>');
    expect(postedBody).toContain('<ID>InternetGatewayDevice.X_Config.Wifi.Radio.2.</ID><wifienable>1</wifienable>');
  });
});
