import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Authentication System (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  const testEmail = `e2e_${Date.now()}@example.com`;
  const testPassword = 'Password123!';

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    if (prisma) {
      await prisma.user.deleteMany({
        where: { email: testEmail },
      });
    }
    if (app) {
      await app.close();
    }
  });

  function extractCookies(setCookieHeader: string[] | string | undefined) {
    const list = Array.isArray(setCookieHeader)
      ? setCookieHeader
      : setCookieHeader
        ? [setCookieHeader]
        : [];
    return list.map((cookie) => cookie.split(';')[0]);
  }

  it('validates registration payload and rejects invalid input with 400', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ name: 'A', email: 'not-an-email', password: '123' })
      .expect(400);
  });

  it('registers a user, sets httpOnly cookies, and rejects duplicate email with 409', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Test User',
        email: testEmail,
        password: testPassword,
      })
      .expect(201);

    const body = res.body as {
      user: { id: string; name: string; email: string; password?: string };
    };
    expect(body.user.email).toBe(testEmail);
    expect(body.user.name).toBe('Test User');
    expect(body.user.password).toBeUndefined();

    const cookies = extractCookies(res.headers['set-cookie']);
    expect(cookies.some((c) => c.startsWith('access_token='))).toBe(true);
    expect(cookies.some((c) => c.startsWith('refresh_token='))).toBe(true);

    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        name: 'Test User',
        email: testEmail,
        password: testPassword,
      })
      .expect(409);
  });

  it('protects /users/me and returns current user when authenticated', async () => {
    await request(app.getHttpServer()).get('/users/me').expect(401);

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: testEmail, password: testPassword })
      .expect(200);

    const cookies = extractCookies(loginRes.headers['set-cookie']);

    const meRes = await request(app.getHttpServer())
      .get('/users/me')
      .set('Cookie', cookies)
      .expect(200);

    const meBody = meRes.body as {
      id: string;
      name: string;
      email: string;
      password?: string;
    };
    expect(meBody.email).toBe(testEmail);
    expect(meBody.password).toBeUndefined();
  });

  it('rotates refresh token, invalidates it on logout, and blocks reuse', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: testEmail, password: testPassword })
      .expect(200);

    const loginCookies = extractCookies(loginRes.headers['set-cookie']);

    const refreshRes = await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Cookie', loginCookies)
      .expect(200);

    const rotatedCookies = extractCookies(refreshRes.headers['set-cookie']);
    expect(rotatedCookies.some((c) => c.startsWith('access_token='))).toBe(
      true,
    );

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Cookie', rotatedCookies)
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/refresh')
      .set('Cookie', rotatedCookies)
      .expect(401);
  });

  it('returns 401 on wrong password and enforces login rate limit (429)', async () => {
    const wrongRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: testEmail, password: 'WrongPassword!' })
      .expect(401);

    const wrongBody = wrongRes.body as { message: string };
    expect(wrongBody.message).toBe('Invalid email or password');

    let hitRateLimit = false;
    for (let i = 0; i < 6; i += 1) {
      const attempt = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: testEmail, password: 'WrongPassword!' });
      if (attempt.status === 429) {
        hitRateLimit = true;
        break;
      }
    }
    expect(hitRateLimit).toBe(true);
  });
});
