import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { loginRequest } from '../api/client';
import { setDevAndroidSuccessfulBase } from '../config/api';

const STORAGE_TOKEN = '@hht_token';
const STORAGE_USER = '@hht_user';

export type AuthUser = {
  id: string;
  username?: string;
  role?: string;
  name?: string;
  employee_code?: string | null;
  section_id?: string | null;
  section_name?: string | null;
};

type AuthCtx = {
  token: string | null;
  user: AuthUser | null;
  ready: boolean;
  login: (
    username: string,
    password: string,
  ) => Promise<{ error?: string; status?: number }>;
  logout: () => Promise<void>;
  isInfra: boolean;
  isAdmin: boolean;
  isTl: boolean;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [t, u] = await Promise.all([
          AsyncStorage.getItem(STORAGE_TOKEN),
          AsyncStorage.getItem(STORAGE_USER),
        ]);
        if (!cancelled) {
          setToken(t);
          setUser(u ? (JSON.parse(u) as AuthUser) : null);
        }
      } finally {
        if (!cancelled) {
          setReady(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username: string, password: string) => {
    const res = await loginRequest(username, password);
    if (!res.ok) {
      return { error: res.message, status: res.status };
    }
    const u = res.data.user as AuthUser;
    await AsyncStorage.setItem(STORAGE_TOKEN, res.data.token);
    await AsyncStorage.setItem(STORAGE_USER, JSON.stringify(u));
    setToken(res.data.token);
    setUser(u);
    return {};
  }, []);

  const logout = useCallback(async () => {
    await AsyncStorage.removeItem(STORAGE_TOKEN);
    await AsyncStorage.removeItem(STORAGE_USER);
    setDevAndroidSuccessfulBase(null);
    setToken(null);
    setUser(null);
  }, []);

  const isInfra = user?.role === 'INFRA_MANAGER';
  const isAdmin = user?.role === 'ADMIN';
  const isTl = user?.role === 'TEAM_LEAD';

  const value = useMemo(
    () => ({
      token,
      user,
      ready,
      login,
      logout,
      isInfra,
      isAdmin,
      isTl,
    }),
    [token, user, ready, login, logout, isInfra, isAdmin, isTl],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) {
    throw new Error('useAuth outside AuthProvider');
  }
  return v;
}
