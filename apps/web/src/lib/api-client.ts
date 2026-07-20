import type { AuthResponse, AuthUser } from '@repo/types';
import { useAuthStore } from '@/stores/auth-store';

const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown;
  auth?: boolean;
};

let refreshPromise: Promise<boolean> | null = null;

async function refreshAccessToken(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!res.ok) {
      useAuthStore.getState().clearSession();
      return false;
    }
    const data = (await res.json()) as AuthResponse;
    useAuthStore.getState().setSession(data);
    return true;
  } catch {
    useAuthStore.getState().clearSession();
    return false;
  }
}

export async function apiClient<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { body, auth = true, headers, ...rest } = options;

  const requestHeaders: HeadersInit = {
    ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
    ...headers,
  };

  if (auth) {
    let token = useAuthStore.getState().getAccessToken();
    if (!token) {
      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }
      const refreshed = await refreshPromise;
      if (!refreshed) {
        throw new ApiError(401, 'Session expired');
      }
      token = useAuthStore.getState().getAccessToken();
    }
    if (token) {
      (requestHeaders as Record<string, string>)['Authorization'] =
        `Bearer ${token}`;
    }
  }

  const response = await fetch(`${API_URL}${path}`, {
    ...rest,
    headers: requestHeaders,
    credentials: 'include',
    body:
      body instanceof FormData
        ? body
        : body !== undefined
          ? JSON.stringify(body)
          : undefined,
  });

  if (response.status === 401 && auth) {
    if (!refreshPromise) {
      refreshPromise = refreshAccessToken().finally(() => {
        refreshPromise = null;
      });
    }
    const refreshed = await refreshPromise;
    if (refreshed) {
      return apiClient<T>(path, options);
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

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

export const authApi = {
  registerOrganization: (body: unknown) =>
    apiClient<AuthResponse>('/auth/register-organization', {
      method: 'POST',
      body,
      auth: false,
    }),

  login: (body: unknown) =>
    apiClient<AuthResponse>('/auth/login', {
      method: 'POST',
      body,
      auth: false,
    }),

  logout: () =>
    apiClient<void>('/auth/logout', {
      method: 'POST',
      auth: false,
    }),

  me: () => apiClient<AuthUser>('/auth/me'),

  refresh: () =>
    apiClient<AuthResponse>('/auth/refresh', {
      method: 'POST',
      auth: false,
    }),
};
