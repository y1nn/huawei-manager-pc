import { useState, useEffect, useCallback, useRef, lazy, Suspense, type ReactNode } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { HuaweiAPI } from './api/huaweiApi';
import Layout from './components/Layout';
import ErrorBoundary from './components/ErrorBoundary';
import { automationService } from './utils/automationService';
import { AppContext, useApp, type AppContextType } from './context/AppContext';

export { useApp, AppContext, type AppContextType };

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

function PageLoader() {
  return (
    <div className="flex items-center justify-center min-h-[400px] animate-fade-in">
      <div className="flex flex-col items-center gap-3">
        <div className="w-9 h-9 border-3 border-cyan-500/20 border-t-cyan-400 rounded-full animate-spin" />
        <span className="text-xs text-cyan-300 font-bold">جاري تحميل الصفحة...</span>
      </div>
    </div>
  );
}

function AppProvider({ children }: { children: ReactNode }) {
  const [host, setHost] = useState(() => localStorage.getItem('hmanager_host') || '192.168.8.1');
  const [isConnected, setIsConnected] = useState(false);
  // Strictly false by default unless user explicitly chose demo mode!
  const [isDemo, setIsDemoState] = useState(() => localStorage.getItem('hmanager_demo') === 'true');
  const [isLoggedIn, setIsLoggedIn] = useState(() => localStorage.getItem('hmanager_logged') === 'true');
  const [currentUser, setCurrentUser] = useState(() => localStorage.getItem('hmanager_user') || 'admin');

  const [api] = useState(() => {
    const isDemoSaved = localStorage.getItem('hmanager_demo') === 'true';
    const a = new HuaweiAPI(localStorage.getItem('hmanager_host') || '192.168.8.1');
    a.setDemo(isDemoSaved);
    return a;
  });

  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const setIsDemo = (val: boolean) => {
    setIsDemoState(val);
    localStorage.setItem('hmanager_demo', val ? 'true' : 'false');
    api.setDemo(val);
    if (val) {
      setIsConnected(true);
      setIsLoggedIn(true);
    } else {
      setIsConnected(false);
      checkAuth().catch(() => {});
    }
  };

  const handleSetHost = (newHost: string) => {
    setHost(newHost);
    localStorage.setItem('hmanager_host', newHost);
    api.setRouterHost(newHost);
  };

  const checkAuth = useCallback(async (): Promise<boolean> => {
    if (isDemo) {
      if (isMountedRef.current) {
        setIsLoggedIn(true);
        setIsConnected(true);
      }
      return true;
    }
    try {
      const res = await api.checkLoginState();
      if (!isMountedRef.current) return false;
      setIsConnected(true);
      if (res.state === 0) {
        setIsLoggedIn(true);
        if (res.username) setCurrentUser(res.username);
        localStorage.setItem('hmanager_logged', 'true');
        return true;
      } else {
        // Attempt silent auto-reconnect if remember credentials exist
        const relogged = await api.tryAutoRelogin();
        if (!isMountedRef.current) return false;
        if (relogged) {
          setIsLoggedIn(true);
          localStorage.setItem('hmanager_logged', 'true');
          return true;
        }
        setIsLoggedIn(false);
        localStorage.removeItem('hmanager_logged');
        return false;
      }
    } catch {
      if (isMountedRef.current) {
        setIsConnected(false);
        setIsLoggedIn(false);
      }
      return false;
    }
  }, [api, isDemo]);

  useEffect(() => {
    api.setRouterHost(host);
  }, [host, api]);

  useEffect(() => {
    automationService.setApi(api);
  }, [api]);

  useEffect(() => {
    let active = true;
    checkAuth().then(() => {
      if (!active) return;
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [checkAuth]);

  return (
    <AppContext.Provider value={{
      api,
      host,
      setHost: handleSetHost,
      isConnected,
      setIsConnected,
      isDemo,
      setIsDemo,
      isLoggedIn,
      setIsLoggedIn,
      currentUser,
      setCurrentUser,
      checkAuth,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppProvider>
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
              </Route>
            </Routes>
          </Suspense>
        </AppProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
