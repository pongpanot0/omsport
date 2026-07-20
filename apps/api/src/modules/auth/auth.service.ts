import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type {
  AuthResponse,
  AuthUser,
  LoginInput,
  RegisterOrganizationInput,
  Role,
} from '@repo/types';
import { PrismaService } from '../../database/prisma.service';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import type { JwtPayload } from './types';

type AuthUserRow = {
  id: string;
  organization_id: string;
  email: string;
  password_hash: string;
  first_name: string;
  last_name: string;
  role: Role;
  status: 'ACTIVE' | 'INVITED' | 'DISABLED';
  avatar_url: string | null;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
  org_id: string;
  org_name: string;
  org_slug: string;
  org_plan: 'FREE' | 'STARTER' | 'PRO' | 'ENTERPRISE';
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly password: PasswordService,
    private readonly tokens: TokenService,
  ) {}

  async registerOrganization(
    input: RegisterOrganizationInput,
    ip?: string,
  ): Promise<AuthResponse & { refreshToken: string }> {
    const slug =
      input.organizationSlug ?? this.slugify(input.organizationName);

    const existingOrg = await this.prisma.organization.findUnique({
      where: { slug },
    });
    if (existingOrg) {
      throw new ConflictException(
        `Organization slug "${slug}" is already taken`,
      );
    }

    const passwordHash = await this.password.hash(input.password);

    const organization = await this.prisma.organization.create({
      data: {
        name: input.organizationName,
        slug,
      },
    });

    const user = await this.prisma.withTenant(organization.id, async (tx) => {
      return tx.user.create({
        data: {
          organizationId: organization.id,
          email: input.email.toLowerCase(),
          passwordHash,
          firstName: input.firstName,
          lastName: input.lastName,
          role: 'OWNER',
          status: 'ACTIVE',
        },
      });
    });

    return this.issueAuthResponse(
      user.id,
      user.email,
      organization.id,
      user.role,
      ip,
    );
  }

  async login(
    input: LoginInput,
    ip?: string,
  ): Promise<AuthResponse & { refreshToken: string }> {
    const email = input.email.toLowerCase();
    const slug = input.organizationSlug ?? null;

    const users = await this.prisma.$queryRaw<AuthUserRow[]>`
      SELECT * FROM auth_find_users_by_email(${email}, ${slug})
    `;

    if (users.length === 0) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (users.length > 1 && !input.organizationSlug) {
      throw new BadRequestException(
        'Multiple organizations found for this email. Provide organizationSlug.',
      );
    }

    const user = users[0]!;
    const valid = await this.password.verify(
      user.password_hash,
      input.password,
    );
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.prisma.withTenant(user.organization_id, async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });
    });

    return this.issueAuthResponse(
      user.id,
      user.email,
      user.organization_id,
      user.role,
      ip,
    );
  }

  async refresh(
    rawRefreshToken: string,
    ip?: string,
  ): Promise<AuthResponse & { refreshToken: string }> {
    const tokenHash = this.password.hashToken(rawRefreshToken);

    const rows = await this.prisma.$queryRaw<
      Array<{
        id: string;
        u_id: string;
        u_email: string;
        u_organization_id: string;
        u_role: Role;
        u_status: 'ACTIVE' | 'INVITED' | 'DISABLED';
      }>
    >`
      SELECT * FROM auth_find_refresh_token(${tokenHash})
    `;

    const stored = rows[0];
    if (!stored || stored.u_status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid refresh token');
    }

    await this.prisma.withTenant(stored.u_organization_id, async (tx) => {
      await tx.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date() },
      });
    });

    return this.issueAuthResponse(
      stored.u_id,
      stored.u_email,
      stored.u_organization_id,
      stored.u_role,
      ip,
    );
  }

  async logout(rawRefreshToken?: string): Promise<void> {
    if (!rawRefreshToken) return;
    const tokenHash = this.password.hashToken(rawRefreshToken);

    const rows = await this.prisma.$queryRaw<
      Array<{ id: string; u_organization_id: string }>
    >`
      SELECT id, u_organization_id FROM auth_find_refresh_token(${tokenHash})
    `;
    const stored = rows[0];
    if (!stored) return;

    await this.prisma.withTenant(stored.u_organization_id, async (tx) => {
      await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }

  async me(payload: JwtPayload): Promise<AuthUser> {
    return this.prisma.withTenant(payload.organizationId, async (tx) => {
      const user = await tx.user.findFirst({
        where: {
          id: payload.sub,
          organizationId: payload.organizationId,
          status: 'ACTIVE',
        },
        include: { organization: true },
      });

      if (!user) {
        throw new UnauthorizedException('User not found');
      }

      return this.toAuthUser(user);
    });
  }

  private async issueAuthResponse(
    userId: string,
    email: string,
    organizationId: string,
    role: JwtPayload['role'],
    ip?: string,
  ): Promise<AuthResponse & { refreshToken: string }> {
    const jwtPayload: JwtPayload = {
      sub: userId,
      email,
      organizationId,
      role,
    };

    const { accessToken, expiresIn } =
      await this.tokens.signAccessToken(jwtPayload);

    const rawRefresh = this.password.generateToken();
    const tokenHash = this.password.hashToken(rawRefresh);

    const user = await this.prisma.withTenant(organizationId, async (tx) => {
      await tx.refreshToken.create({
        data: {
          userId,
          tokenHash,
          expiresAt: this.tokens.getRefreshExpiresAt(),
          createdByIp: ip,
        },
      });

      return tx.user.findUniqueOrThrow({
        where: { id: userId },
        include: { organization: true },
      });
    });

    return {
      user: this.toAuthUser(user),
      tokens: { accessToken, expiresIn },
      refreshToken: rawRefresh,
    };
  }

  private toAuthUser(user: {
    id: string;
    organizationId: string;
    email: string;
    firstName: string;
    lastName: string;
    role: JwtPayload['role'];
    status: 'ACTIVE' | 'INVITED' | 'DISABLED';
    avatarUrl: string | null;
    lastLoginAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    organization: {
      id: string;
      name: string;
      slug: string;
      plan: 'FREE' | 'STARTER' | 'PRO' | 'ENTERPRISE';
    };
  }): AuthUser {
    return {
      id: user.id,
      organizationId: user.organizationId,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status,
      avatarUrl: user.avatarUrl,
      lastLoginAt: user.lastLoginAt,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      organization: {
        id: user.organization.id,
        name: user.organization.name,
        slug: user.organization.slug,
        plan: user.organization.plan,
      },
    };
  }

  private slugify(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50);
  }
}
