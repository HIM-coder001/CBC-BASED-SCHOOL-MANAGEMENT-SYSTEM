# CBC-Based School Management System

A multi-school management platform for organizing day-to-day school operations, learner records, CBC assessments, and timetable planning.

## Features

- School registration and role-based accounts for administrators, teachers, students, and parents
- Student, teacher, class, and parent records, including spreadsheet imports and paginated lists
- School-scoped student admission numbers
- Attendance, assignments, assessments, competencies, learner profiles, and report cards
- Fee management and optional M-Pesa payment integrations
- Timetable configuration, conflict-aware timetable generation, draft editing, publishing, templates, substitutions, and CSV export
- Versioned REST API, currently v1

## Technology

- Frontend: React, Vite, Tailwind CSS, Zustand
- Backend: Node.js, Express
- Database: MySQL, accessed through Prisma ORM

## Requirements

- Node.js 20 or later
- npm
- MySQL 8 or compatible MySQL server

## Local development

### 1. Configure the database and server

Create a MySQL database, then copy `server/.env.example` to `server/.env`. Set `DATABASE_URL` to your database and replace `JWT_SECRET` with a secure random value (at least 32 characters). Configure email and M-Pesa variables only if you intend to use those integrations.

Example database URL:

```env
DATABASE_URL=mysql://user:password@localhost:3306/cbc_school
```

Install the server dependencies, generate Prisma Client, and apply migrations:

```bash
cd server
npm ci
npx prisma generate
npm run prisma:migrate
```

Start the API in development mode:

```bash
npm run dev
```

The API listens on `http://localhost:5000`. Check `http://localhost:5000/health` to verify it is running.

### 2. Configure and start the frontend

In another terminal:

```bash
cd client
npm ci
npm run dev
```

Vite prints the local frontend URL when it starts (normally `http://localhost:5173`). The frontend uses `http://localhost:5000/api` by default, which remains a backward-compatible alias to `/api/v1`. To use another API URL, set `VITE_API_URL` in the client environment.

## Useful commands

Run these commands from their respective `server` or `client` directories:

| Purpose | Command |
| --- | --- |
| Run backend tests | `npm test` (server) |
| Validate the Prisma schema | `npx prisma validate` (server; requires `DATABASE_URL`) |
| Apply pending migrations | `npm run prisma:migrate` (server) |
| Start the frontend | `npm run dev` (client) |
| Lint the frontend | `npm run lint` (client) |
| Build the frontend for production | `npm run build` (client) |

GitHub Actions runs Prisma validation, backend tests, frontend lint, and a frontend production build on pushes and pull requests.

## API

The versioned API base URL is:

```text
http://localhost:5000/api/v1
```

Most endpoints require a Bearer access token. API endpoint details, request examples, and role access are documented in [`server/API_DOCUMENTATION.md`](server/API_DOCUMENTATION.md). A Postman collection is available at [`server/CBC_API_Postman_Collection.json`](server/CBC_API_Postman_Collection.json).

## Deployment notes

- Set production environment variables through your hosting provider's secret manager. Do not commit `.env` files, credentials, or signing secrets.
- Configure `DATABASE_URL`, a strong `JWT_SECRET`, `ALLOWED_ORIGINS`, and required integration secrets for the production environment.
- Back up the production database before applying migrations. Run `npm run prisma:migrate` from the server directory as part of the deployment process.
- The database migration previously applied and verified during development was the local database only; production must be migrated independently.
