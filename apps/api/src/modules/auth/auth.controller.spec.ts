import { AuthController } from './auth.controller';

describe('AuthController mobile token endpoints', () => {
  const auth = {
    login: jest.fn(),
    refresh: jest.fn(),
    logout: jest.fn(),
  };
  const config = { get: jest.fn() };
  const controller = new AuthController(auth as never, config as never);
  const request = {
    headers: {},
    ip: '127.0.0.1',
  } as never;
  const tokens = {
    user: {
      id: 'user-1',
      organizationId: 'org-1',
      email: 'staff@example.com',
      firstName: 'Staff',
      lastName: 'Demo',
      role: 'STAFF',
      status: 'ACTIVE',
      avatarUrl: null,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      organization: {
        id: 'org-1',
        name: 'ABC Distribution',
        slug: 'abc-distribution',
        plan: 'FREE',
      },
    },
    tokens: { accessToken: 'access-token', expiresIn: 900 },
    refreshToken: 'refresh-token',
  };

  beforeEach(() => jest.clearAllMocks());

  it('returns the refresh token in the mobile login response', async () => {
    auth.login.mockResolvedValue(tokens);

    await expect(
      controller.mobileLogin(
        {
          email: 'staff@example.com',
          password: 'Demo1234!',
          organizationSlug: 'abc-distribution',
        },
        request,
      ),
    ).resolves.toEqual(tokens);
    expect(auth.login).toHaveBeenCalledWith(
      {
        email: 'staff@example.com',
        password: 'Demo1234!',
        organizationSlug: 'abc-distribution',
      },
      '127.0.0.1',
    );
  });

  it('rotates a supplied mobile refresh token', async () => {
    auth.refresh.mockResolvedValue(tokens);

    await expect(
      controller.mobileRefresh({ refreshToken: 'refresh-token' }, request),
    ).resolves.toEqual(tokens);
    expect(auth.refresh).toHaveBeenCalledWith('refresh-token', '127.0.0.1');
  });

  it('revokes a supplied mobile refresh token on logout', async () => {
    await expect(
      controller.mobileLogout({ refreshToken: 'refresh-token' }),
    ).resolves.toBeUndefined();
    expect(auth.logout).toHaveBeenCalledWith('refresh-token');
  });
});
