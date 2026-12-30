// src/context/AuthContext.tsx

import { createContext, useContext, useState, type ReactNode } from "react";
import {
  login as loginApi,
  registerSuperAdmin,
} from "../api/auth";
import {
  getToken,
  setToken,
  clearToken,
  getStoredAdmin,
  setStoredAdmin,
} from "../lib/auth";
import type { Admin } from "../types";

interface AuthContextValue {
  admin: Admin | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<Admin>;
  // One-time bootstrap registration — stores the fresh owner session.
  registerOwner: (name: string, email: string, password: string) => Promise<void>;
  // Stores a fresh session after a password change re-issues the token.
  setSession: (token: string, admin: Admin) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [admin, setAdmin] = useState<Admin | null>(() =>
    getStoredAdmin<Admin>(),
  );
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(
    () => !!getToken(),
  );

  function applySession(token: string, nextAdmin: Admin) {
    setToken(token);
    setStoredAdmin(nextAdmin);
    setAdmin(nextAdmin);
    setIsAuthenticated(true);
  }

  async function login(email: string, password: string) {
    const result = await loginApi(email, password);
    applySession(result.token, result.admin);
    return result.admin;
  }

  async function registerOwner(name: string, email: string, password: string) {
    const result = await registerSuperAdmin(name, email, password);
    applySession(result.token, result.admin);
  }

  function setSession(token: string, nextAdmin: Admin) {
    applySession(token, nextAdmin);
  }

  function logout() {
    clearToken();
    setAdmin(null);
    setIsAuthenticated(false);
  }

  return (
    <AuthContext.Provider
      value={{
        admin,
        isAuthenticated,
        login,
        registerOwner,
        setSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
