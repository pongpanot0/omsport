import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCookieAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  LoginSchema,
  RefreshTokenSchema,
  RegisterOrganizationSchema,
  type LoginInput,
  type RefreshTokenInput,
  type RegisterOrganizationInput,
} from '@repo/types';
import type { Request, Response } from 'express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import type { Env } from '../../config/env.schema';
import { AuthService } from './auth.service';
import { REFRESH_COOKIE_NAME, type JwtPayload } from './types';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  @Public()
  @Post('register-organization')
  @ApiOperation({ summary: 'Register a new organization and owner account' })
  @ApiBody({
    schema: {
      type: 'object',
      required: [
        'organizationName',
        'firstName',
        'lastName',
        'email',
        'password',
      ],
      properties: {
        organizationName: { type: 'string', example: 'ABC Distribution' },
        organizationSlug: { type: 'string', example: 'abc-distribution' },
        firstName: { type: 'string', example: 'Demo' },
        lastName: { type: 'string', example: 'Owner' },
        email: { type: 'string', example: 'demo@example.com' },
        password: { type: 'string', example: 'Demo1234!' },
      },
    },
  })
  async registerOrganization(
    @Body(new ZodValidationPipe(RegisterOrganizationSchema))
    body: RegisterOrganizationInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.registerOrganization(
      body,
      this.clientIp(req),
    );
    this.setRefreshCookie(res, result.refreshToken);
    const { refreshToken: _, ...response } = result;
    return response;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email and password' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['email', 'password'],
      properties: {
        email: { type: 'string', example: 'demo@example.com' },
        password: { type: 'string', example: 'Demo1234!' },
        organizationSlug: { type: 'string', example: 'abc-distribution' },
      },
    },
  })
  async login(
    @Body(new ZodValidationPipe(LoginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(body, this.clientIp(req));
    this.setRefreshCookie(res, result.refreshToken);
    const { refreshToken: _, ...response } = result;
    return response;
  }

  @Public()
  @Post('mobile/login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Login for native clients and return an access/refresh token pair',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['email', 'password'],
      properties: {
        email: { type: 'string', example: 'staff@example.com' },
        password: { type: 'string', example: 'Demo1234!' },
        organizationSlug: { type: 'string', example: 'abc-distribution' },
      },
    },
  })
  async mobileLogin(
    @Body(new ZodValidationPipe(LoginSchema)) body: LoginInput,
    @Req() req: Request,
  ) {
    return this.auth.login(body, this.clientIp(req));
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(REFRESH_COOKIE_NAME)
  @ApiOperation({ summary: 'Rotate refresh token and issue a new access token' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const raw = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (!raw) {
      res.clearCookie(REFRESH_COOKIE_NAME, this.cookieOptions());
      throw new UnauthorizedException('Refresh token missing');
    }

    try {
      const result = await this.auth.refresh(raw, this.clientIp(req));
      this.setRefreshCookie(res, result.refreshToken);
      const { refreshToken: _, ...response } = result;
      return response;
    } catch (error) {
      res.clearCookie(REFRESH_COOKIE_NAME, this.cookieOptions());
      throw error;
    }
  }

  @Public()
  @Post('mobile/refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rotate a native refresh token and issue a new token pair',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['refreshToken'],
      properties: {
        refreshToken: { type: 'string' },
      },
    },
  })
  async mobileRefresh(
    @Body(new ZodValidationPipe(RefreshTokenSchema)) body: RefreshTokenInput,
    @Req() req: Request,
  ) {
    return this.auth.refresh(body.refreshToken, this.clientIp(req));
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke refresh token and clear cookie' })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const raw = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    await this.auth.logout(raw);
    res.clearCookie(REFRESH_COOKIE_NAME, this.cookieOptions());
  }

  @Public()
  @Post('mobile/logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke a native refresh token' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['refreshToken'],
      properties: {
        refreshToken: { type: 'string' },
      },
    },
  })
  async mobileLogout(
    @Body(new ZodValidationPipe(RefreshTokenSchema)) body: RefreshTokenInput,
  ) {
    await this.auth.logout(body.refreshToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get the current authenticated user' })
  async me(@CurrentUser() user: JwtPayload) {
    return this.auth.me(user);
  }

  private setRefreshCookie(res: Response, token: string) {
    res.cookie(REFRESH_COOKIE_NAME, token, {
      ...this.cookieOptions(),
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  }

  private cookieOptions() {
    const secure = this.config.get('COOKIE_SECURE', { infer: true });
    return {
      httpOnly: true,
      secure,
      sameSite: 'strict' as const,
      path: '/',
    };
  }

  private clientIp(req: Request): string | undefined {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') {
      return forwarded.split(',')[0]?.trim();
    }
    return req.ip;
  }
}
