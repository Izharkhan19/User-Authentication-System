import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let authService: AuthService;
  let userFindUnique: jest.Mock;
  let userCreate: jest.Mock<
    Promise<unknown>,
    [{ data: { name: string; email: string; password: string } }]
  >;
  let refreshCreate: jest.Mock;
  let refreshFindUnique: jest.Mock;
  let refreshUpdate: jest.Mock;
  let refreshUpdateMany: jest.Mock;
  let signAsync: jest.Mock;
  let verifyAsync: jest.Mock;
  let configGet: jest.Mock;

  beforeEach(() => {
    userFindUnique = jest.fn();
    userCreate = jest.fn<
      Promise<unknown>,
      [{ data: { name: string; email: string; password: string } }]
    >();
    refreshCreate = jest.fn();
    refreshFindUnique = jest.fn();
    refreshUpdate = jest.fn();
    refreshUpdateMany = jest.fn();

    const prisma = {
      user: {
        findUnique: userFindUnique,
        create: userCreate,
      },
      refreshToken: {
        create: refreshCreate,
        findUnique: refreshFindUnique,
        update: refreshUpdate,
        updateMany: refreshUpdateMany,
      },
    } as unknown as PrismaService;

    let tokenSeq = 0;
    signAsync = jest.fn(() => {
      tokenSeq += 1;
      return Promise.resolve(`signed-token-${tokenSeq}`);
    });
    verifyAsync = jest.fn();

    const jwtService = {
      signAsync,
      verifyAsync,
    } as unknown as JwtService;

    configGet = jest.fn((key: string) => {
      if (key === 'JWT_ACCESS_SECRET') return 'test-access-secret';
      if (key === 'JWT_REFRESH_SECRET') return 'test-refresh-secret';
      return undefined;
    });

    const configService = {
      get: configGet,
    } as unknown as ConfigService;

    authService = new AuthService(prisma, jwtService, configService);
  });

  describe('register', () => {
    it('hashes the password, stores a hashed refresh token, and returns user + tokens', async () => {
      userFindUnique.mockResolvedValue(null);
      const createdUser = {
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      };
      userCreate.mockResolvedValue(createdUser);
      refreshCreate.mockResolvedValue({ id: 'rt-1' });

      const result = await authService.register({
        name: ' Alice ',
        email: ' Alice@Example.com ',
        password: 'Password123!',
      });

      expect(userCreate).toHaveBeenCalledTimes(1);
      const createCall = userCreate.mock.calls[0][0];
      expect(createCall.data.name).toBe('Alice');
      expect(createCall.data.email).toBe('alice@example.com');
      expect(createCall.data.password).not.toBe('Password123!');
      expect(
        await bcrypt.compare('Password123!', createCall.data.password),
      ).toBe(true);

      const expectedHash = crypto
        .createHash('sha256')
        .update('signed-token-2')
        .digest('hex');
      expect(refreshCreate).toHaveBeenCalledWith({
        data: {
          tokenHash: expectedHash,
          userId: 'user-1',
          expiresAt: expect.any(Date) as Date,
        },
      });
      expect(result).toEqual({
        user: createdUser,
        access: 'signed-token-1',
        refresh: 'signed-token-2',
      });
    });

    it('throws ConflictException when email already exists', async () => {
      userFindUnique.mockResolvedValue({ id: 'existing-user' });

      await expect(
        authService.register({
          name: 'Alice',
          email: 'alice@example.com',
          password: 'Password123!',
        }),
      ).rejects.toThrow(ConflictException);
      expect(userCreate).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('returns user and tokens on valid credentials', async () => {
      const passwordHash = await bcrypt.hash('Password123!', 4);
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      userFindUnique.mockResolvedValue({
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        password: passwordHash,
        createdAt,
      });
      refreshCreate.mockResolvedValue({ id: 'rt-1' });

      const result = await authService.login({
        email: 'alice@example.com',
        password: 'Password123!',
      });

      expect(result).toEqual({
        user: {
          id: 'user-1',
          name: 'Alice',
          email: 'alice@example.com',
          createdAt,
        },
        access: 'signed-token-1',
        refresh: 'signed-token-2',
      });
    });

    it('throws UnauthorizedException with clear message on wrong password', async () => {
      const passwordHash = await bcrypt.hash('Password123!', 4);
      userFindUnique.mockResolvedValue({
        id: 'user-1',
        name: 'Alice',
        email: 'alice@example.com',
        password: passwordHash,
        createdAt: new Date(),
      });

      await expect(
        authService.login({
          email: 'alice@example.com',
          password: 'WrongPassword!',
        }),
      ).rejects.toThrow(new UnauthorizedException('Invalid email or password'));
    });
  });

  describe('refresh & logout', () => {
    it('rotates refresh token when valid and not revoked', async () => {
      verifyAsync.mockResolvedValue({
        sub: 'user-1',
        email: 'alice@example.com',
      });
      refreshFindUnique.mockResolvedValue({
        id: 'rt-old',
        revoked: false,
        expiresAt: new Date(Date.now() + 60_000),
        user: { id: 'user-1', email: 'alice@example.com' },
      });
      refreshUpdate.mockResolvedValue({ id: 'rt-old', revoked: true });
      refreshCreate.mockResolvedValue({ id: 'rt-new' });

      const result = await authService.refresh('raw-refresh-token');

      expect(refreshUpdate).toHaveBeenCalledWith({
        where: { id: 'rt-old' },
        data: { revoked: true },
      });
      expect(result).toEqual({
        access: 'signed-token-1',
        refresh: 'signed-token-2',
      });
    });

    it('rejects a revoked refresh token', async () => {
      verifyAsync.mockResolvedValue({
        sub: 'user-1',
        email: 'alice@example.com',
      });
      refreshFindUnique.mockResolvedValue({
        id: 'rt-revoked',
        revoked: true,
        expiresAt: new Date(Date.now() + 60_000),
        user: { id: 'user-1', email: 'alice@example.com' },
      });

      await expect(authService.refresh('raw-refresh-token')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(refreshUpdate).not.toHaveBeenCalled();
    });

    it('revokes refresh token on logout', async () => {
      refreshUpdateMany.mockResolvedValue({ count: 1 });

      const result = await authService.logout('raw-refresh-token');

      const expectedHash = crypto
        .createHash('sha256')
        .update('raw-refresh-token')
        .digest('hex');
      expect(refreshUpdateMany).toHaveBeenCalledWith({
        where: { tokenHash: expectedHash, revoked: false },
        data: { revoked: true },
      });
      expect(result).toEqual({ message: 'Logged out successfully' });
    });
  });
});
