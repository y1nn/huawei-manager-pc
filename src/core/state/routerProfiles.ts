/**
 * Multi-Router Profiles Store (Huawei Manager Pro v2.1)
 * - Allows saving and switching between multiple Huawei router hosts (e.g. Home B525, Office CPE).
 * - STRICT SECURITY: ZERO password or credential fields are ever stored or accepted.
 * - Persisted in `localStorage` under `'hmanager_router_profiles_v1'` with strict schema validation.
 */

import { useSyncExternalStore } from 'react';
import { connectionStore } from './appStore';

export interface RouterProfile {
  id: string;
  name: string;
  host: string;
  notes?: string;
  lastModel?: string;
  lastUsedAt: number;
}

export interface RouterProfilesSnapshot {
  profiles: RouterProfile[];
  activeHost: string;
  activeProfileId: string | null;
}

const STORAGE_KEY = 'hmanager_router_profiles_v1';
const IPV4_REGEX = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const HOSTNAME_REGEX =
  /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/;

type Listener = () => void;

export function normalizeRouterHost(raw: string): string {
  return raw.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

export function validateRouterHost(
  raw: string
): { valid: boolean; normalized: string; error?: string } {
  const normalized = normalizeRouterHost(raw);
  if (!normalized) {
    return { valid: false, normalized: '', error: 'يرجى إدخال عنوان الراوتر (مثال: 192.168.8.1)' };
  }

  if (/[\s/?#\\]/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'عنوان الراوتر يجب أن يكون IP أو اسم مضيف فقط بدون مسارات أو مسافات.',
    };
  }

  const colonIdx = normalized.lastIndexOf(':');
  let hostPart = normalized;
  if (colonIdx !== -1) {
    hostPart = normalized.slice(0, colonIdx);
    const portStr = normalized.slice(colonIdx + 1);
    if (!/^\d{1,5}$/.test(portStr)) {
      return { valid: false, normalized, error: 'رقم المنفذ (Port) غير صالح.' };
    }
    const port = Number(portStr);
    if (port < 1 || port > 65535) {
      return { valid: false, normalized, error: 'رقم المنفذ يجب أن يكون بين 1 و 65535.' };
    }
  }

  if (!hostPart) {
    return { valid: false, normalized, error: 'عنوان الراوتر غير صالح.' };
  }

  const ipMatch = IPV4_REGEX.exec(hostPart);
  if (ipMatch) {
    for (let i = 1; i <= 4; i++) {
      const octet = Number(ipMatch[i]);
      if (!Number.isInteger(octet) || octet < 0 || octet > 255) {
        return { valid: false, normalized, error: 'عنوان IPv4 غير صالح.' };
      }
    }
    return { valid: true, normalized };
  }

  if (HOSTNAME_REGEX.test(hostPart)) {
    return { valid: true, normalized };
  }

  return {
    valid: false,
    normalized,
    error: 'صيغة عنوان الراوتر غير صالحة (مثال: 192.168.8.1 أو router.local).',
  };
}

function sanitizeStoredProfile(raw: unknown): RouterProfile | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (typeof obj.name !== 'string' || !obj.name.trim()) return null;
  if (typeof obj.host !== 'string') return null;

  const hostCheck = validateRouterHost(obj.host);
  if (!hostCheck.valid) return null;

  const profile: RouterProfile = {
    id: obj.id.trim(),
    name: obj.name.trim().slice(0, 60),
    host: hostCheck.normalized,
    lastUsedAt:
      typeof obj.lastUsedAt === 'number' && Number.isFinite(obj.lastUsedAt)
        ? obj.lastUsedAt
        : Date.now(),
  };

  if (typeof obj.notes === 'string' && obj.notes.trim()) {
    profile.notes = obj.notes.trim().slice(0, 160);
  }
  if (typeof obj.lastModel === 'string' && obj.lastModel.trim()) {
    profile.lastModel = obj.lastModel.trim().slice(0, 80);
  }

  return profile;
}

function loadProfilesFromStorage(seedHost: string): RouterProfile[] {
  const safeSeedHost = validateRouterHost(seedHost).valid
    ? normalizeRouterHost(seedHost)
    : '192.168.8.1';

  const makeDefault = (): RouterProfile[] => [
    {
      id: 'default',
      name: 'الراوتر الرئيسي',
      host: safeSeedHost,
      lastUsedAt: Date.now(),
    },
  ];

  if (typeof localStorage === 'undefined') {
    return makeDefault();
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seeded = makeDefault();
      persistProfiles(seeded);
      return seeded;
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      const seeded = makeDefault();
      persistProfiles(seeded);
      return seeded;
    }

    const seenHosts = new Set<string>();
    const valid: RouterProfile[] = [];
    for (const item of parsed) {
      const clean = sanitizeStoredProfile(item);
      if (!clean) continue;
      const key = clean.host.toLowerCase();
      if (seenHosts.has(key)) continue;
      seenHosts.add(key);
      valid.push(clean);
    }

    if (valid.length === 0) {
      const seeded = makeDefault();
      persistProfiles(seeded);
      return seeded;
    }

    return valid;
  } catch {
    return makeDefault();
  }
}

function persistProfiles(profiles: RouterProfile[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    // Explicitly project allowed fields only (guarantees zero credential leakage)
    const sanitized = profiles.map((p) => ({
      id: p.id,
      name: p.name,
      host: p.host,
      ...(p.notes ? { notes: p.notes } : {}),
      ...(p.lastModel ? { lastModel: p.lastModel } : {}),
      lastUsedAt: p.lastUsedAt,
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota / privacy-mode errors
  }
}

function generateProfileId(): string {
  return `router-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

class RouterProfilesStore {
  private profiles: RouterProfile[];
  private activeHost: string;
  private snapshot: RouterProfilesSnapshot;
  private readonly listeners = new Set<Listener>();

  constructor() {
    this.activeHost = normalizeRouterHost(connectionStore.getSnapshot().routerHost) || '192.168.8.1';
    this.profiles = loadProfilesFromStorage(this.activeHost);
    this.snapshot = this.buildSnapshot();

    connectionStore.subscribe(() => {
      const nextHost =
        normalizeRouterHost(connectionStore.getSnapshot().routerHost) || '192.168.8.1';
      if (nextHost !== this.activeHost) {
        this.activeHost = nextHost;
        this.commit();
      }
    });
  }

  private buildSnapshot(): RouterProfilesSnapshot {
    const activeLower = this.activeHost.toLowerCase();
    const match = this.profiles.find((p) => p.host.toLowerCase() === activeLower) ?? null;
    return {
      profiles: this.profiles.map((p) => ({ ...p })),
      activeHost: this.activeHost,
      activeProfileId: match ? match.id : null,
    };
  }

  private commit(): void {
    this.snapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('[RouterProfiles] listener error:', err);
      }
    }
  }

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): RouterProfilesSnapshot => this.snapshot;

  addProfile(input: {
    name: string;
    host: string;
    notes?: string;
  }): { ok: boolean; profile?: RouterProfile; error?: string } {
    const cleanName = (input.name ?? '').trim().slice(0, 60);
    if (!cleanName) {
      return { ok: false, error: 'يرجى إدخال اسم واضح للراوتر.' };
    }

    const hostCheck = validateRouterHost(input.host ?? '');
    if (!hostCheck.valid) {
      return { ok: false, error: hostCheck.error || 'عنوان الراوتر غير صالح.' };
    }

    const duplicate = this.profiles.some(
      (p) => p.host.toLowerCase() === hostCheck.normalized.toLowerCase()
    );
    if (duplicate) {
      return {
        ok: false,
        error: `العنوان ${hostCheck.normalized} محفوظ بالفعل في قائمة الراوترات.`,
      };
    }

    const cleanNotes = input.notes?.trim().slice(0, 160);
    const profile: RouterProfile = {
      id: generateProfileId(),
      name: cleanName,
      host: hostCheck.normalized,
      ...(cleanNotes ? { notes: cleanNotes } : {}),
      lastUsedAt: Date.now(),
    };

    this.profiles = [...this.profiles, profile];
    persistProfiles(this.profiles);
    this.commit();

    return { ok: true, profile: { ...profile } };
  }

  updateProfile(
    id: string,
    patch: { name?: string; host?: string; notes?: string }
  ): { ok: boolean; error?: string } {
    const idx = this.profiles.findIndex((p) => p.id === id);
    if (idx === -1) {
      return { ok: false, error: 'ملف الراوتر غير موجود.' };
    }

    const existing = this.profiles[idx];
    let nextName = existing.name;
    let nextHost = existing.host;
    let nextNotes = existing.notes;

    if (patch.name !== undefined) {
      const cleanName = patch.name.trim().slice(0, 60);
      if (!cleanName) {
        return { ok: false, error: 'اسم الراوتر لا يمكن أن يكون فارغاً.' };
      }
      nextName = cleanName;
    }

    if (patch.host !== undefined) {
      const hostCheck = validateRouterHost(patch.host);
      if (!hostCheck.valid) {
        return { ok: false, error: hostCheck.error || 'عنوان الراوتر غير صالح.' };
      }
      const duplicate = this.profiles.some(
        (p) => p.id !== id && p.host.toLowerCase() === hostCheck.normalized.toLowerCase()
      );
      if (duplicate) {
        return {
          ok: false,
          error: `العنوان ${hostCheck.normalized} مستخدم بالفعل في ملف راوتر آخر.`,
        };
      }
      nextHost = hostCheck.normalized;
    }

    if (patch.notes !== undefined) {
      const cleanNotes = patch.notes.trim().slice(0, 160);
      nextNotes = cleanNotes || undefined;
    }

    const wasActive = existing.host.toLowerCase() === this.activeHost.toLowerCase();
    const updated: RouterProfile = {
      ...existing,
      name: nextName,
      host: nextHost,
      notes: nextNotes,
    };

    this.profiles = this.profiles.map((p, i) => (i === idx ? updated : p));
    persistProfiles(this.profiles);

    if (wasActive && nextHost !== existing.host) {
      this.activeHost = nextHost;
      this.commit();
      connectionStore.setHost(nextHost);
    } else {
      this.commit();
    }

    return { ok: true };
  }

  deleteProfile(id: string): { ok: boolean; error?: string } {
    if (this.profiles.length <= 1) {
      return { ok: false, error: 'لا يمكن حذف آخر ملف راوتر متبقٍ.' };
    }

    const target = this.profiles.find((p) => p.id === id);
    if (!target) {
      return { ok: false, error: 'ملف الراوتر غير موجود.' };
    }

    const wasActive = target.host.toLowerCase() === this.activeHost.toLowerCase();
    this.profiles = this.profiles.filter((p) => p.id !== id);
    persistProfiles(this.profiles);

    if (wasActive && this.profiles.length > 0) {
      const fallback = this.profiles[0];
      this.activeHost = fallback.host;
      this.commit();
      connectionStore.setHost(fallback.host);
    } else {
      this.commit();
    }

    return { ok: true };
  }

  switchToProfile(id: string): { ok: boolean; profile?: RouterProfile; error?: string } {
    const idx = this.profiles.findIndex((p) => p.id === id);
    if (idx === -1) {
      return { ok: false, error: 'ملف الراوتر غير موجود.' };
    }

    const updated: RouterProfile = {
      ...this.profiles[idx],
      lastUsedAt: Date.now(),
    };

    this.profiles = this.profiles.map((p, i) => (i === idx ? updated : p));
    this.activeHost = updated.host;
    persistProfiles(this.profiles);
    this.commit();

    connectionStore.setHost(updated.host);
    return { ok: true, profile: { ...updated } };
  }

  syncActiveHost(host: string, modelName?: string): void {
    const hostCheck = validateRouterHost(host ?? '');
    if (!hostCheck.valid) return;

    const normalized = hostCheck.normalized;
    const cleanModel = modelName?.trim().slice(0, 80) || undefined;
    const now = Date.now();

    const idx = this.profiles.findIndex(
      (p) => p.host.toLowerCase() === normalized.toLowerCase()
    );

    if (idx === -1) {
      const created: RouterProfile = {
        id: generateProfileId(),
        name: cleanModel || normalized,
        host: normalized,
        ...(cleanModel ? { lastModel: cleanModel } : {}),
        lastUsedAt: now,
      };
      this.profiles = [...this.profiles, created];
      this.activeHost = normalized;
      persistProfiles(this.profiles);
      this.commit();
      return;
    }

    const existing = this.profiles[idx];
    const modelChanged = Boolean(cleanModel && existing.lastModel !== cleanModel);
    const staleTimestamp = now - existing.lastUsedAt > 60_000;
    const hostChanged = this.activeHost.toLowerCase() !== normalized.toLowerCase();

    if (!modelChanged && !staleTimestamp && !hostChanged) {
      return;
    }

    const updated: RouterProfile = {
      ...existing,
      lastModel: cleanModel || existing.lastModel,
      lastUsedAt: now,
    };

    this.profiles = this.profiles.map((p, i) => (i === idx ? updated : p));
    this.activeHost = normalized;
    persistProfiles(this.profiles);
    this.commit();
  }
}

export const routerProfilesStore = new RouterProfilesStore();

export function useRouterProfiles(): RouterProfilesSnapshot {
  return useSyncExternalStore(
    routerProfilesStore.subscribe,
    routerProfilesStore.getSnapshot,
    routerProfilesStore.getSnapshot
  );
}
