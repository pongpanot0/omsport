import type { AuthResponse, AuthUser } from '@repo/types';
import { create } from 'zustand';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  expiresAt: number | null;
  setSession: (response: AuthResponse) => void;
  setUser: (user: AuthUser) => void;
  clearSession: () => void;
  getAccessToken: () => string | null;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  accessToken: null,
  expiresAt: null,

  setSession: (response) => {
    set({
      user: response.user,
      accessToken: response.tokens.accessToken,
      expiresAt: Date.now() + response.tokens.expiresIn * 1000,
    });
  },

  setUser: (user) => set({ user }),

  clearSession: () =>
    set({
      user: null,
      accessToken: null,
      expiresAt: null,
    }),

  getAccessToken: () => {
    const { accessToken, expiresAt } = get();
    if (!accessToken || !expiresAt) return null;
    // Treat as expired 30s early
    if (Date.now() >= expiresAt - 30_000) return null;
    return accessToken;
  },
}));
