# Full Stack User Authentication System

A full-stack authentication system built with **Next.js (App Router, TypeScript)**, **NestJS**, **Prisma**, and **PostgreSQL**, using `httpOnly` cookie-based JWT access tokens (`15m`) and database-backed rotating refresh tokens (`7d`).

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, Zustand
- **Backend:** NestJS 11, TypeScript, Passport (`passport-jwt`), `bcrypt`, `@nestjs/throttler`, Swagger (`@nestjs/swagger`)
- **Database:** PostgreSQL 16 + Prisma ORM (`@prisma/client` + `@prisma/adapter-pg`)
- **Tooling:** Docker Compose, ESLint, Jest, Supertest

---

## Project Structure

```text
User-Authentication-System/
├── docker-compose.yml            # PostgreSQL 16 service
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma         # User and RefreshToken models
│   │   └── migrations/           # SQL migration history
│   ├── prisma7.config.ts         # Prisma 7 CLI & datasource config
│   ├── src/
│   │   ├── auth/                 # AuthController, AuthService, DTOs, JwtStrategy, JwtAuthGuard
│   │   ├── users/                # UsersController (GET /users/me)
│   │   ├── prisma/               # Global PrismaModule & PrismaService
│   │   ├── app.module.ts
│   │   └── main.ts               # CORS, cookie-parser, ValidationPipe, Swagger
│   └── test/                     # E2E tests
└── frontend/
    ├── app/                      # /, /login, /register, /dashboard, /profile
    ├── lib/                      # api() wrapper with transparent 401 refresh + useCurrentUser
    ├── store/                    # Zustand user store (never stores tokens)
    └── proxy.ts                  # Route protection for /dashboard and /profile
```

---

## Features Implemented

- **Registration & Login:** Input validation via `class-validator`, passwords hashed with `bcrypt`, clear error feedback (`409` on duplicate email, `401` `"Invalid email or password"` on bad credentials).
- **Cookie-Based Auth:** Short-lived JWT access token (`15m`) and long-lived refresh token (`7d`) stored exclusively in `httpOnly` cookies (`SameSite=Lax`, `Secure` in production).
- **Database-Backed Refresh Token Rotation:** Refresh tokens include a unique `jti`, are SHA-256 hashed in PostgreSQL (`RefreshToken`), rotated on `/auth/refresh`, and marked `revoked: true` on `/auth/logout`.
- **Transparent Frontend Refresh:** `lib/api.ts` sends `credentials: 'include'` and automatically calls `/auth/refresh` on `401` (deduplicated across concurrent requests) before retrying once.
- **Protected Frontend Routes:** `frontend/proxy.ts` blocks unauthenticated navigation to `/dashboard` and `/profile`, and pages verify session state via `GET /users/me`.
- **Login Rate Limiting (Bonus):** `POST /auth/login` is rate-limited via `@nestjs/throttler` (5 requests per minute per IP, returning `429 Too Many Requests`).
- **OpenAPI / Swagger:** Auto-generated API docs served at `/api`.

---

## Local Setup

### Prerequisites

- Node.js `>= 20.19` (or `22` / `24`)
- Docker & Docker Compose (or a local PostgreSQL 16 instance)

### 1. Start PostgreSQL

From the repository root:

```bash
docker compose up -d
```

### 2. Configure & Run the Backend

```bash
cd backend
cp .env.example .env
npm install
npx prisma migrate deploy
npx prisma generate
npm run start:dev
```

- Backend API runs at `http://localhost:4000`
- Swagger UI runs at `http://localhost:4000/api`

### 3. Configure & Run the Frontend

Open a new terminal from the repository root:

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

- Frontend runs at `http://localhost:3000`

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description | Example |
| --- | --- | --- |
| `NODE_ENV` | Runtime environment (`development` or `production`) | `development` |
| `PORT` | Backend HTTP port | `4000` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://postgres:postgres@localhost:5432/authdb?schema=public` |
| `JWT_ACCESS_SECRET` | Secret used to sign/verify 15m access tokens | `replace-with-random-access-secret` |
| `JWT_REFRESH_SECRET` | Secret used to sign/verify 7d refresh tokens | `replace-with-random-refresh-secret` |
| `FRONTEND_URL` | Allowed CORS origin for cookie requests | `http://localhost:3000` |

### Frontend (`frontend/.env.local`)

| Variable | Description | Example |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | Backend base URL | `http://localhost:4000` |

---

## API Endpoints

| Method | Endpoint | Auth | Description | Status Codes |
| --- | --- | --- | --- | --- |
| `POST` | `/auth/register` | Public | Create account & set cookies | `201`, `400`, `409` |
| `POST` | `/auth/login` | Public (rate-limited) | Verify credentials & set cookies | `200`, `400`, `401`, `429` |
| `POST` | `/auth/refresh` | `refresh_token` cookie | Rotate refresh token & issue new access token | `200`, `401` |
| `POST` | `/auth/logout` | Cookie (optional) | Revoke refresh token & clear cookies | `200` |
| `GET` | `/users/me` | `access_token` cookie | Get current authenticated user | `200`, `401` |

---

## Architecture & Security Decisions

- **`httpOnly` Cookies over `localStorage`:** Prevents XSS scripts from reading JWTs directly; paired with `credentials: 'include'` and explicit CORS origin configuration.
- **Hashed Refresh Tokens in PostgreSQL:** Refresh tokens are SHA-256 hashed (`RefreshToken.tokenHash`) and include a per-token `jti` (`crypto.randomUUID()`), preventing raw token leakage on DB compromise and enabling immediate revocation + rotation.
- **Next.js App Router + `proxy.ts`:** Uses Next.js 16 `proxy.ts` for fast optimistic route redirects on `/dashboard` and `/profile`, paired with backend `GET /users/me` verification and Zustand for non-sensitive UI state (`id`, `name`, `email`, `createdAt`).
- **Prisma 7 Driver Adapter (`@prisma/adapter-pg`):** Configures `PrismaService` with `PrismaPg` and `ConfigService` while keeping NestJS modules cleanly layered (`auth`, `users`, `prisma`).

---

## Tests & Quality Checks

### Backend

```bash
cd backend
npm run lint
npm test           # AuthService unit tests
npm run test:e2e   # End-to-end HTTP + PostgreSQL auth tests
```

### Frontend

```bash
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```
