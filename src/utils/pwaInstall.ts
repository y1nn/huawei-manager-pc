/**
 * Windows / Desktop PWA Install Prompt & Service Worker Registration.
 * - Captures `beforeinstallprompt` & `appinstalled` events with a referentially stable
 *   `useSyncExternalStore` hook (`usePwaInstall`).
 * - Skips Service Worker registration completely on Capacitor Android (`isNativeAndroid()`).
 */

import { useSyncExternalStore } from 'react';
import { isNativeAndroid } from '../core/transport/nativeNet';

export interface PwaInstallState {
  canInstall: boolean;
  isInstalled: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  readonly platforms?: string[];
  prompt(): Promise<void>;
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type Listener = () => void;

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.matchMedia?.('(display-mode: standalone)').matches) {
      return true;
    }
    const nav = navigator as Navigator & { standalone?: boolean };
    return Boolean(nav.standalone);
  } catch {
    return false;
  }
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let listenerInitialized = false;
let state: PwaInstallState = {
  canInstall: false,
  isInstalled: detectStandalone(),
};
const listeners = new Set<Listener>();

function emit(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  }
}

function setState(next: PwaInstallState): void {
  if (next.canInstall === state.canInstall && next.isInstalled === state.isInstalled) {
    return;
  }
  state = next;
  emit();
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PwaInstallState {
  return state;
}

export function initPwaInstallListener(): void {
  if (listenerInitialized || typeof window === 'undefined' || isNativeAndroid()) {
    return;
  }
  listenerInitialized = true;

  if (detectStandalone()) {
    setState({ canInstall: false, isInstalled: true });
  }

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    setState({
      canInstall: true,
      isInstalled: false,
    });
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    setState({
      canInstall: false,
      isInstalled: true,
    });
  });
}

export function usePwaInstall(): PwaInstallState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt || isNativeAndroid()) {
    return 'unavailable';
  }

  const promptEvent = deferredPrompt;
  deferredPrompt = null;

  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setState({ canInstall: false, isInstalled: true });
      return 'accepted';
    }
    setState({ canInstall: false, isInstalled: detectStandalone() });
    return 'dismissed';
  } catch {
    setState({ canInstall: false, isInstalled: detectStandalone() });
    return 'unavailable';
  }
}

export async function registerPwaServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (isNativeAndroid()) {
    return null;
  }
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return null;
  }
  if (!('serviceWorker' in navigator)) {
    return null;
  }

  const isSecureContext =
    window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

  if (!isSecureContext) {
    return null;
  }

  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}
