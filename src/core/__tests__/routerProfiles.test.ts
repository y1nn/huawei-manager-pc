import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const STORAGE_KEY = 'hmanager_router_profiles_v1';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

let mockRouterHost = '192.168.8.1';
const mockListeners = new Set<() => void>();
const mockSetHost = vi.fn((host: string) => {
  mockRouterHost = host;
  for (const listener of mockListeners) {
    listener();
  }
});

vi.mock('../state/appStore', () => ({
  connectionStore: {
    getSnapshot: () => ({ routerHost: mockRouterHost }),
    subscribe: (listener: () => void) => {
      mockListeners.add(listener);
      return () => {
        mockListeners.delete(listener);
      };
    },
    setHost: (host: string) => mockSetHost(host),
  },
}));

async function loadFreshProfilesModule() {
  vi.resetModules();
  return import('../state/routerProfiles');
}

describe('Multi-Router Profiles Store (routerProfiles.ts)', () => {
  beforeEach(() => {
    mockRouterHost = '192.168.8.1';
    mockListeners.clear();
    mockSetHost.mockClear();
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('host normalization & validation', () => {
    it('normalizes protocols, whitespace, and trailing slashes', async () => {
      const { normalizeRouterHost, validateRouterHost } = await loadFreshProfilesModule();
      expect(normalizeRouterHost('  http://192.168.8.1///  ')).toBe('192.168.8.1');
      expect(normalizeRouterHost('https://router.local/')).toBe('router.local');

      expect(validateRouterHost('http://192.168.8.1/')).toEqual({
        valid: true,
        normalized: '192.168.8.1',
      });
      expect(validateRouterHost('192.168.1.1:8080').valid).toBe(true);
      expect(validateRouterHost('huawei-cpe.local').valid).toBe(true);

      for (const bad of [
        '',
        '   ',
        '192.168.8.1/api',
        '192.168.8.1?x=1',
        '192.168.8.999',
        '192.168.8.1:0',
        '192.168.8.1:70000',
        '192.168.8.1:abc',
        'bad host',
      ]) {
        expect(validateRouterHost(bad).valid).toBe(false);
      }
    });
  });

  describe('default seeding & CRUD lifecycle', () => {
    it('seeds default profile from active connectionStore host when storage is empty', async () => {
      mockRouterHost = '192.168.100.1';
      const { routerProfilesStore } = await loadFreshProfilesModule();

      const snap = routerProfilesStore.getSnapshot();
      expect(snap.profiles).toHaveLength(1);
      expect(snap.profiles[0].id).toBe('default');
      expect(snap.profiles[0].host).toBe('192.168.100.1');
      expect(snap.activeHost).toBe('192.168.100.1');
      expect(snap.activeProfileId).toBe('default');
    });

    it('adds normalized profiles and rejects invalid or duplicate hosts', async () => {
      const { routerProfilesStore } = await loadFreshProfilesModule();

      expect(routerProfilesStore.addProfile({ name: '   ', host: '192.168.1.1' }).ok).toBe(false);
      expect(routerProfilesStore.addProfile({ name: 'Bad', host: '999.1.1.1' }).ok).toBe(false);
      expect(
        routerProfilesStore.addProfile({ name: 'Dup', host: 'http://192.168.8.1/' }).ok
      ).toBe(false);

      const added = routerProfilesStore.addProfile({
        name: '  Office B525  ',
        host: 'https://192.168.1.1/',
        notes: '  Roof antenna  ',
      });
      expect(added.ok).toBe(true);
      expect(added.profile?.name).toBe('Office B525');
      expect(added.profile?.host).toBe('192.168.1.1');
      expect(added.profile?.notes).toBe('Roof antenna');

      expect(routerProfilesStore.getSnapshot().profiles).toHaveLength(2);
    });

    it('updates profiles, prevents duplicate hosts, and syncs connectionStore when active host changes', async () => {
      const { routerProfilesStore } = await loadFreshProfilesModule();
      const second = routerProfilesStore.addProfile({ name: 'Backup', host: '192.168.1.1' });
      expect(second.ok).toBe(true);

      // Reject missing id, empty name, and duplicate host
      expect(routerProfilesStore.updateProfile('missing-id', { name: 'X' }).ok).toBe(false);
      expect(routerProfilesStore.updateProfile('default', { name: '   ' }).ok).toBe(false);
      expect(routerProfilesStore.updateProfile('default', { host: '192.168.1.1' }).ok).toBe(false);

      // Update active profile host -> should call connectionStore.setHost
      const res = routerProfilesStore.updateProfile('default', {
        name: 'Home B525',
        host: 'http://192.168.8.2/',
        notes: 'Main gaming router',
      });
      expect(res.ok).toBe(true);
      expect(mockSetHost).toHaveBeenCalledWith('192.168.8.2');

      const snap = routerProfilesStore.getSnapshot();
      expect(snap.activeHost).toBe('192.168.8.2');
      const updated = snap.profiles.find((p) => p.id === 'default');
      expect(updated?.name).toBe('Home B525');
      expect(updated?.notes).toBe('Main gaming router');
    });

    it('switches profiles and refuses to delete the last remaining profile', async () => {
      const { routerProfilesStore } = await loadFreshProfilesModule();

      // Cannot delete last remaining profile
      expect(routerProfilesStore.deleteProfile('default').ok).toBe(false);

      const added = routerProfilesStore.addProfile({ name: 'Office', host: '192.168.1.1' });
      const officeId = added.profile!.id;

      const sw = routerProfilesStore.switchToProfile(officeId);
      expect(sw.ok).toBe(true);
      expect(mockSetHost).toHaveBeenCalledWith('192.168.1.1');
      expect(routerProfilesStore.getSnapshot().activeProfileId).toBe(officeId);

      // Deleting the currently active profile falls back to the first remaining profile
      const del = routerProfilesStore.deleteProfile(officeId);
      expect(del.ok).toBe(true);
      expect(mockSetHost).toHaveBeenLastCalledWith('192.168.8.1');
      expect(routerProfilesStore.getSnapshot().profiles).toHaveLength(1);
      expect(routerProfilesStore.getSnapshot().activeProfileId).toBe('default');
    });

    it('syncActiveHost updates detected router model and creates profiles for new hosts', async () => {
      const { routerProfilesStore } = await loadFreshProfilesModule();

      routerProfilesStore.syncActiveHost('192.168.8.1', 'B525s-65a');
      let snap = routerProfilesStore.getSnapshot();
      expect(snap.profiles[0].lastModel).toBe('B525s-65a');

      routerProfilesStore.syncActiveHost('192.168.2.1', 'B818-263');
      snap = routerProfilesStore.getSnapshot();
      expect(snap.profiles).toHaveLength(2);
      const created = snap.profiles.find((p) => p.host === '192.168.2.1');
      expect(created?.name).toBe('B818-263');
      expect(created?.lastModel).toBe('B818-263');
      expect(snap.activeHost).toBe('192.168.2.1');

      // Invalid host is safely ignored
      routerProfilesStore.syncActiveHost('not a valid host/path', 'Fake');
      expect(routerProfilesStore.getSnapshot().profiles).toHaveLength(2);
    });
  });

  describe('strict zero-password security guarantee', () => {
    it('never stores, accepts, or retains password/credential fields in memory or localStorage', async () => {
      // Seed localStorage with poisoned credential fields
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify([
          {
            id: 'default',
            name: 'Home',
            host: '192.168.8.1',
            password: 'super-secret-password',
            pass: '123456',
            token: 'csrf-leak',
            cookie: 'SessionID=secret',
            lastUsedAt: 1_700_000_000_000,
          },
        ])
      );

      const { routerProfilesStore } = await loadFreshProfilesModule();

      // Attempt to smuggle password via runtime cast on addProfile
      const addRes = routerProfilesStore.addProfile({
        name: 'Office',
        host: '192.168.1.1',
        notes: 'Desk',
        ...({ password: 'leaked-password', secret: 'xyz' } as Record<string, unknown>),
      });
      expect(addRes.ok).toBe(true);

      const snap = routerProfilesStore.getSnapshot();
      const forbiddenKeys = ['password', 'pass', 'pwd', 'secret', 'token', 'cookie', 'auth'];
      for (const profile of snap.profiles) {
        for (const key of Object.keys(profile)) {
          expect(forbiddenKeys).not.toContain(key.toLowerCase());
        }
      }

      const persistedRaw = localStorage.getItem(STORAGE_KEY) ?? '';
      expect(persistedRaw).not.toContain('password');
      expect(persistedRaw).not.toContain('super-secret-password');
      expect(persistedRaw).not.toContain('leaked-password');
      expect(persistedRaw).not.toContain('SessionID');
      expect(persistedRaw).not.toContain('csrf-leak');
    });
  });
});
