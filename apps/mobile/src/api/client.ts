import type {
  AuthResponse,
  AuthUser,
  LoginInput,
  RefreshTokenInput,
} from '@repo/types';
import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  saveRefreshToken,
  setAccessToken,
} from '../auth/session';

const API_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export type MobileAuthResponse = AuthResponse & { refreshToken: string };

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly errors?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
  auth?: boolean;
  retryOnUnauthorized?: boolean;
};

let refreshPromise: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  const refreshToken = await getRefreshToken();
  if (!refreshToken) return false;

  try {
    const response = await fetch(`${API_URL}/auth/mobile/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken } satisfies RefreshTokenInput),
    });
    if (!response.ok) {
      await clearSession();
      return false;
    }

    const result = (await response.json()) as MobileAuthResponse;
    setAccessToken(result.tokens.accessToken);
    await saveRefreshToken(result.refreshToken);
    return true;
  } catch {
    await clearSession();
    return false;
  }
}

async function refreshOnce() {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export async function apiClient<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const {
    body,
    auth = true,
    retryOnUnauthorized = true,
    headers,
    ...request
  } = options;
  const requestHeaders: Record<string, string> = {
    ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...(headers as Record<string, string> | undefined),
  };

  if (auth) {
    let token = getAccessToken();
    if (!token) {
      const refreshed = await refreshOnce();
      if (!refreshed) throw new ApiError(401, 'Session expired');
      token = getAccessToken();
    }
    if (token) requestHeaders.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...request,
    headers: requestHeaders,
    body:
      body instanceof FormData
        ? body
        : body === undefined
          ? undefined
          : JSON.stringify(body),
  });

  if (response.status === 401 && auth && retryOnUnauthorized) {
    if (await refreshOnce()) {
      return apiClient<T>(path, { ...options, retryOnUnauthorized: false });
    }
  }

  if (response.status === 204) return undefined as T;

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      response.status,
      (data as { message?: string }).message ?? 'Request failed',
      (data as { errors?: unknown }).errors,
    );
  }
  return data as T;
}

export const mobileAuthApi = {
  login: (body: LoginInput) =>
    apiClient<MobileAuthResponse>('/auth/mobile/login', {
      method: 'POST',
      body,
      auth: false,
    }),

  me: () => apiClient<AuthUser>('/auth/me'),

  logout: async () => {
    const refreshToken = await getRefreshToken();
    if (refreshToken) {
      await apiClient<void>('/auth/mobile/logout', {
        method: 'POST',
        body: { refreshToken } satisfies RefreshTokenInput,
        auth: false,
      });
    }
    await clearSession();
  },
};
