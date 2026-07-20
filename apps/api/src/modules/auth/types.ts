import type { Role } from '@repo/types';

export interface JwtPayload {
  sub: string;
  email: string;
  organizationId: string;
  role: Role;
}

export const REFRESH_COOKIE_NAME = 'refresh_token';
