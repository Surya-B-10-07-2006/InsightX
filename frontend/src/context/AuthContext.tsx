import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { api, clearClientAuth, setCsrfToken } from '../services/api';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (csrfToken: string, user: User) => void;
  logout: () => void;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    const resetOnOpen = async () => {
      const previousCsrfToken = sessionStorage.getItem('insightx_csrf');
      clearClientAuth();
      setUser(null);
      setCsrfToken(previousCsrfToken);
      try { await api.post('/auth/boot'); } catch { /* an unavailable backend cannot authenticate this page */ }
      setCsrfToken(null);
      setIsLoading(false);
    };

    resetOnOpen();
    const handleUnauthorized = () => logout(false);
    window.addEventListener('insightx:unauthorized', handleUnauthorized);
    const channel = 'BroadcastChannel' in window ? new BroadcastChannel('insightx-auth') : null;
    channel?.addEventListener('message', handleUnauthorized);
    return () => { window.removeEventListener('insightx:unauthorized', handleUnauthorized); channel?.close(); };
  }, []);

  const login = (newCsrfToken: string, newUser: User) => {
    setCsrfToken(newCsrfToken);
    setUser(newUser);
  };

  useEffect(() => {
    if (!user) return;
    let timeout: number;
    const expire = () => { timeout = window.setTimeout(() => logout(), 30 * 60 * 1000); };
    const reset = () => { window.clearTimeout(timeout); expire(); };
    ['pointerdown', 'keydown', 'touchstart'].forEach((event) => window.addEventListener(event, reset));
    expire();
    return () => {
      window.clearTimeout(timeout);
      ['pointerdown', 'keydown', 'touchstart'].forEach((event) => window.removeEventListener(event, reset));
    };
  }, [user]);

  const logout = (broadcast = true) => {
    void api.post('/auth/logout', {}, {
      headers: { 'X-CSRF-Token': sessionStorage.getItem('insightx_csrf') || '' },
    }).catch(() => undefined);
    clearClientAuth();
    setCsrfToken(null);
    setUser(null);
    if (broadcast && 'BroadcastChannel' in window) {
      const channel = new BroadcastChannel('insightx-auth');
      channel.postMessage('logout');
      channel.close();
    }
    if (window.location.pathname !== '/auth') window.location.replace('/auth');
  };

  const updateUser = (updatedUser: User) => {
    setUser(updatedUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        updateUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
