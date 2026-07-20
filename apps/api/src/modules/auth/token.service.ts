import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Env } from '../../config/env.schema';
import type { JwtPayload as AccessTokenPayload } from './types';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async signAccessToken(payload: AccessTokenPayload): Promise<{
    accessToken: string;
    expiresIn: number;
  }> {
    const expiresIn = this.config.get('JWT_ACCESS_EXPIRES_IN', { infer: true });
    const accessToken = await this.jwt.signAsync(
      {
        sub: payload.sub,
        email: payload.email,
        organizationId: payload.organizationId,
        role: payload.role,
      },
      {
        secret: this.config.get('JWT_ACCESS_SECRET', { infer: true }),
        expiresIn: expiresIn as `${number}${'s' | 'm' | 'h' | 'd'}`,
      },
    );

    return {
      accessToken,
      expiresIn: this.parseExpiresToSeconds(expiresIn),
    };
  }

  private parseExpiresToSeconds(value: string): number {
    const match = /^(\d+)([smhd])$/.exec(value);
    if (!match) return 900;
    const amount = Number(match[1]);
    const unit = match[2];
    switch (unit) {
      case 's':
        return amount;
      case 'm':
        return amount * 60;
      case 'h':
        return amount * 3600;
      case 'd':
        return amount * 86400;
      default:
        return 900;
    }
  }

  getRefreshExpiresAt(): Date {
    const value = this.config.get('JWT_REFRESH_EXPIRES_IN', { infer: true });
    const seconds = this.parseExpiresToSeconds(value);
    return new Date(Date.now() + seconds * 1000);
  }
}
