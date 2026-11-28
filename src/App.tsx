import { useEffect, lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import ErrorBoundary from './components/ErrorBoundary';
import { connectionStore, telemetryStore } from './core/state/appStore';
import { routerProfilesStore } from './core/state/routerProfiles';
import { telemetryDb } from './core/storage/telemetryDb';
import { decodeTowerCell } from './utils/bandInfo';
import { ipHunterService } from './utils/ipHunterService';
import { automationService } from './utils/automationService';
import { pingTarget } from './utils/pingDiagnostics';
import { useApp } from './context/AppContext';

export { useApp };

const Dashboard = lazy(() => import('./pages/Dashboard'));
const SignalDetails = lazy(() => import('./pages/SignalDetails'));
const BandLocking = lazy(() => import('./pages/BandLocking'));
const AntennaAlignment = lazy(() => import('./pages/AntennaAlignment'));
const SmsManager = lazy(() => import('./pages/SmsManager'));
const UssdDialer = lazy(() => import('./pages/UssdDialer'));
const SystemSettings = lazy(() => import('./pages/SystemSettings'));
const Diagnostics = lazy(() => import('./pages/Diagnostics'));
const Automation = lazy(() => import('./pages/Automation'));
const WifiSecurity = lazy(() => import('./pages/WifiSecurity'));

// Guard against React StrictMode double-fire bootstrap on initial mount
let initialBootstrapTriggered = false;

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[360px] animate-fade-in">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-cyan-500/20 border-t-cyan-400 rounded-full animate-spin" />
        <span className="text-xs text-cyan-300 font-bold">جاري تحميل الصفحة...</span>
      </div>
    </div>
  );
}

const TELEMETRY_RECORD_INTERVAL_MS = 30_000;
const BACKGROUND_EU_PING_INTERVAL_MS = 5 * 60 * 1000;
const BACKGROUND_EU_PING_STALE_MS = 10 * 60 * 1000;
const BACKGROUND_EU_PING_TARGET = {
  id: 'eu_frankfurt_aws',
  host: 'dynamodb.eu-central-1.amazonaws.com',
  port: 443,
} as const;

function TelemetryBridge() {
  useEffect(() => {
    if (!initialBootstrapTriggered) {
      initialBootstrapTriggered = true;
      void connectionStore.connectAndVerify();
    }

    const bridgeAbort = new AbortController();
    let lastWanIp: string | null = null;
    let lastSignalRef: unknown = null;
    let lastTickAt: number | null = null;
    let lastSyncedModelKey = '';

    let lastEuPingAttemptAt = 0;
    let latestEuPingMs: number | null = null;
    let latestEuPingCapturedAt = 0;
    let euPingInFlight = false;

    const syncProfileModel = () => {
      const conn = connectionStore.getSnapshot();
      const modelName = conn.capabilities?.modelName?.trim();
      if (conn.mode !== 'live' || !modelName) return;
      const syncKey = `${conn.routerHost}|${modelName}`;
      if (syncKey === lastSyncedModelKey) return;
      lastSyncedModelKey = syncKey;
      routerProfilesStore.syncActiveHost(conn.routerHost, modelName);
    };

    const maybeTriggerBackgroundEuPing = () => {
      const now = Date.now();
      if (euPingInFlight || bridgeAbort.signal.aborted) return;
      if (now - lastEuPingAttemptAt < BACKGROUND_EU_PING_INTERVAL_MS) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;

      const conn = connectionStore.getSnapshot();
      if (conn.mode !== 'live' || conn.phase !== 'AUTHENTICATED') return;

      lastEuPingAttemptAt = now;
      euPingInFlight = true;
      void pingTarget(BACKGROUND_EU_PING_TARGET, bridgeAbort.signal)
        .then((res) => {
          if (bridgeAbort.signal.aborted) return;
          if (res.ok && res.latencyMs !== null && Number.isFinite(res.latencyMs)) {
            latestEuPingMs = res.latencyMs;
            latestEuPingCapturedAt = Date.now();
          }
        })
        .catch(() => undefined)
        .finally(() => {
          euPingInFlight = false;
        });
    };

    const recordLiveTelemetrySample = () => {
      const conn = connectionStore.getSnapshot();
      const snap = telemetryStore.getSnapshot();

      // Strictly record ONLY in Live + Authenticated mode with valid signal (NEVER in demo mode)
      if (conn.mode !== 'live' || conn.phase !== 'AUTHENTICATED' || !snap.signal) {
        return;
      }

      maybeTriggerBackgroundEuPing();

      const sig = snap.signal;
      const tower = sig.cellId
        ? decodeTowerCell(sig.cellId, sig.pci, sig.tac, sig.plmn)
        : null;
      const fallbackEnodeb = sig.enodebId ? Number(sig.enodebId) : NaN;
      const enodebId =
        tower && tower.enodebId > 0
          ? tower.enodebId
          : Number.isFinite(fallbackEnodeb) && fallbackEnodeb > 0
            ? fallbackEnodeb
            : null;

      const now = Date.now();
      const euPingMs =
        latestEuPingMs !== null && now - latestEuPingCapturedAt <= BACKGROUND_EU_PING_STALE_MS
          ? latestEuPingMs
          : null;

      void telemetryDb.recordSample({
        timestamp: now,
        host: conn.routerHost,
        rsrp: typeof sig.rsrp === 'number' && Number.isFinite(sig.rsrp) && sig.rsrp < 0 ? sig.rsrp : null,
        rsrq: typeof sig.rsrq === 'number' && Number.isFinite(sig.rsrq) && sig.rsrq < 0 ? sig.rsrq : null,
        sinr: typeof sig.sinr === 'number' && Number.isFinite(sig.sinr) ? sig.sinr : null,
        band: sig.band || '',
        enodebId,
        pci: tower ? tower.pci : null,
        wanIp: snap.wanIp || null,
        euPingMs,
      });
    };

    syncProfileModel();
    const unsubConn = connectionStore.subscribe(() => {
      syncProfileModel();
    });

    const unsubTelemetry = telemetryStore.subscribe(() => {
      const conn = connectionStore.getSnapshot();
      const snap = telemetryStore.getSnapshot();

      // Strictly run active monitors ONLY in Live + Authenticated mode
      if (conn.mode !== 'live' || conn.phase !== 'AUTHENTICATED') {
        lastWanIp = null;
        lastSignalRef = null;
        return;
      }

      if (snap.wanIp && snap.wanIp !== lastWanIp) {
        lastWanIp = snap.wanIp;
        ipHunterService.checkIpWatchdog(snap.wanIp);
      }

      if (snap.signal && snap.signal !== lastSignalRef) {
        lastSignalRef = snap.signal;
        ipHunterService.checkTowerHandover(snap.signal);
        maybeTriggerBackgroundEuPing();
      }

      // Forward tick to automationService only if it isn't already self-subscribed via start()
      if (snap.lastTickAt !== lastTickAt) {
        lastTickAt = snap.lastTickAt;
        if (!automationService.getSnapshot().isStarted) {
          automationService.onTelemetryTick(snap);
        }
      }
    });

    const recordTimer = setInterval(recordLiveTelemetrySample, TELEMETRY_RECORD_INTERVAL_MS);

    return () => {
      clearInterval(recordTimer);
      bridgeAbort.abort();
      unsubConn();
      unsubTelemetry();
    };
  }, []);

  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <TelemetryBridge />
        <Suspense fallback={<PageLoader />}>
          <Routes>
            <Route path="/" element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="signal" element={<SignalDetails />} />
              <Route path="diagnostics" element={<Diagnostics />} />
              <Route path="bands" element={<BandLocking />} />
              <Route path="antenna" element={<AntennaAlignment />} />
              <Route path="wifi" element={<WifiSecurity />} />
              <Route path="sms" element={<SmsManager />} />
              <Route path="ussd" element={<UssdDialer />} />
              <Route path="automation" element={<Automation />} />
              <Route path="system" element={<SystemSettings />} />
              <Route path="settings" element={<Navigate to="/system" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
