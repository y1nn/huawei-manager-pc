import { createContext, useContext } from 'react';
import type { HuaweiAPI } from '../api/huaweiApi';

export interface AppContextType {
  api: HuaweiAPI;
  host: string;
  setHost: (h: string) => void;
  isConnected: boolean;
  setIsConnected: (c: boolean) => void;
  isDemo: boolean;
  setIsDemo: (d: boolean) => void;
  isLoggedIn: boolean;
  setIsLoggedIn: (logged: boolean) => void;
  currentUser: string;
  setCurrentUser: (u: string) => void;
  checkAuth: () => Promise<boolean>;
}

export const AppContext = createContext<AppContextType | null>(null);

export function useApp(): AppContextType {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within AppProvider');
  }
  return ctx;
}
