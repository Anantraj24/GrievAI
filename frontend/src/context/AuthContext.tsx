/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { User, UserRole } from '../types';
import { api } from '../api/api';
import { storage } from '../services/storage';
import { mapApiUserToUser } from '../utils/userMapper';

const IS_DEMO_ENABLED =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';

let inflightProfileRequest: Promise<User | null> | null = null;
let inflightProfileToken: string | null = null;

function isTokenPotentiallyValid(token: string | null): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

interface AuthContextType {
  isAuthenticated: boolean;
  userRole: UserRole | null;
  user: User | null;
  isLoading: boolean;
  login: (
    token: string,
    role?: UserRole,
    userObj?: User,
    onBeforeCommit?: (committedRole: UserRole) => void
  ) => Promise<User | null>;
  logout: () => void;
  switchRole: (role: UserRole) => void;
  updateCurrentUser: (updates: Partial<User>) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const clearSession = useCallback(() => {
    localStorage.removeItem('access_token');
    storage.remove('grievai_current_user');
    storage.remove('grievai_current_role');
    storage.remove('grievai_grievances');
    storage.remove('grievai_sla_policies');
    storage.remove('grievai_audit_logs');
    storage.remove('grievai_institutional_issues');
    setIsAuthenticated(false);
    setUser(null);
    setUserRole(null);
  }, []);

  const fetchProfile = useCallback(
    async (onBeforeCommit?: (committedRole: UserRole) => void): Promise<User | null> => {
      const token = localStorage.getItem('access_token');
      if (!isTokenPotentiallyValid(token)) {
        if (token) clearSession();
        return null;
      }

      const runFetch = async (): Promise<User | null> => {
        try {
          const res = await api.get('/auth/me');
          const fetchedUser = mapApiUserToUser(res.data, { nameFallbackFromEmail: true });
          const mappedRole = fetchedUser.role;

          storage.set('grievai_current_user', fetchedUser);
          storage.set('grievai_current_role', mappedRole);
          onBeforeCommit?.(mappedRole);
          setUser(fetchedUser);
          setUserRole(mappedRole);
          setIsAuthenticated(true);
          return fetchedUser;
        } catch (err: unknown) {
          const status = (err as { response?: { status?: number } })?.response?.status;
          if (status === 401) {
            clearSession();
          }
          return null;
        } finally {
          if (inflightProfileToken === token) {
            inflightProfileRequest = null;
            inflightProfileToken = null;
          }
        }
      };

      if (!onBeforeCommit && inflightProfileRequest && inflightProfileToken === token) {
        return inflightProfileRequest;
      }

      const promise = runFetch();
      if (!onBeforeCommit) {
        inflightProfileToken = token;
        inflightProfileRequest = promise;
      }
      return promise;
    },
    [clearSession]
  );

  useEffect(() => {
    let cancelled = false;
    const initAuth = async () => {
      const token = localStorage.getItem('access_token');
      if (token) {
        await fetchProfile();
      } else {
        clearSession();
      }
      if (!cancelled) {
        setIsLoading(false);
      }
    };

    void initAuth();
    return () => {
      cancelled = true;
    };
  }, [fetchProfile, clearSession]);

  const login = useCallback(
    async (
      token: string,
      explicitRole?: UserRole,
      customUser?: User,
      onBeforeCommit?: (committedRole: UserRole) => void
    ): Promise<User | null> => {
      localStorage.setItem('access_token', token);
      inflightProfileRequest = null;
      inflightProfileToken = null;
      storage.remove('grievai_current_user');
      storage.remove('grievai_current_role');

      if (customUser) {
        storage.set('grievai_current_user', customUser);
        storage.set('grievai_current_role', customUser.role);
        onBeforeCommit?.(customUser.role);
        setUser(customUser);
        setUserRole(customUser.role);
        setIsAuthenticated(true);
        return customUser;
      }

      const liveUser = await fetchProfile(onBeforeCommit);
      if (!liveUser && explicitRole && IS_DEMO_ENABLED) {
        storage.set('grievai_current_role', explicitRole);
        onBeforeCommit?.(explicitRole);
        setUserRole(explicitRole);
        setIsAuthenticated(true);
      }
      return liveUser;
    },
    [fetchProfile]
  );

  const switchRole = useCallback(
    (role: UserRole) => {
      if (!IS_DEMO_ENABLED) return;
      setUserRole(role);
      storage.set('grievai_current_role', role);
      if (user) {
        const updatedUser = { ...user, role };
        setUser(updatedUser);
        storage.set('grievai_current_user', updatedUser);
      }
    },
    [user]
  );

  const updateCurrentUser = useCallback(
    (updates: Partial<User>) => {
      if (!user) return;
      const updated = { ...user, ...updates };
      setUser(updated);
      storage.set('grievai_current_user', updated);
    },
    [user]
  );

  const refreshUser = useCallback(async () => {
    await fetchProfile();
  }, [fetchProfile]);

  const logout = useCallback(() => {
    const token = localStorage.getItem('access_token');
    const revokePromise = token
      ? api
          .post(
            '/auth/logout',
            undefined,
            { headers: { Authorization: `Bearer ${token}` }, timeout: 500 }
          )
          .catch(() => {})
      : Promise.resolve();

    clearSession();
    void Promise.race([
      revokePromise,
      new Promise((resolve) => setTimeout(resolve, 250)),
    ]).finally(() => {
      window.location.replace('/login');
    });
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        userRole,
        user,
        isLoading,
        login,
        logout,
        switchRole,
        updateCurrentUser,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
