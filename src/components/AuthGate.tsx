import React, { createContext, useContext } from 'react';

export interface WorkspaceUser {
  uid: string;
  email: string;
  displayName: string;
}

interface AuthContextValue {
  firebaseUser: WorkspaceUser;
  loading: boolean;
  apiFetch: <T = any>(url: string, options?: RequestInit) => Promise<T>;
}

const DEFAULT_WORKSPACE_USER: WorkspaceUser = {
  uid: 'valora-workspace-operator',
  email: 'controller@valora.id',
  displayName: 'Enterprise Controller',
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const apiFetch = async <T = any>(url: string, options: RequestInit = {}): Promise<T> => {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status})`);
    }
    return data as T;
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser: DEFAULT_WORKSPACE_USER,
        loading: false,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
