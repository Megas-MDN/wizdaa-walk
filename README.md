# Wizdaa API

An API where organizations manage projects and tasks. Each user belongs to one organization, as an `ADMIN` or a `MEMBER`, and never sees data from another one.

Built with NestJS 12, Prisma 8 and PostgreSQL 18.

## Run it

You need Node.js 24 and Docker.

```bash
npm install
cp .env.example .env         # then set JWT_SECRET: openssl rand -base64 32
npm run dc:up                # PostgreSQL on port 5432
npx prisma db migrate        # create the tables
npm run start:dev            # http://localhost:3000
```

The interactive documentation is at <http://localhost:3000/docs>. Sign up, sign in, then paste the `accessToken` under **Authorize**.

## Routes

| Route | Who |
| --- | --- |
| `POST /auth/sign-up`: create an organization and its first admin | Public |
| `POST /auth/sign-in`: get an access token, valid for one hour | Public |
| `POST /auth/sign-out`: revoke the token in use | Any user |
| `GET /me` | Any user |
| `POST /users` | ADMIN |
| `GET /users` | Any user |
| `POST /projects` | ADMIN |
| `GET /projects`, `GET /projects/:name` | Any user |
| `POST /projects/:projectId/tasks` | Any user |
| `GET /projects/:projectId/tasks?status=&assigneeId=` | Any user |
| `GET /projects/:projectId/tasks/:taskId` | Any user |
| `PATCH`, `DELETE /projects/:projectId/tasks/:taskId` | See below |
| `GET /health` | Public |

A project is read by its exact name, URL-encoded (`/projects/New%20website`). Task routes use the project's `id`.

Lists take `limit` (20 by default, 100 at most) and `cursor`, and return `{ items, nextCursor }`.

## Permissions on tasks

| Action | ADMIN | MEMBER |
| --- | --- | --- |
| Edit title, description, status | Any task | Tasks they created or are assigned to |
| Assign | Anyone in the organization | Claim an unassigned task, or drop their own |
| Delete | Any task | Tasks they created |

## How organizations are kept apart

- The organization comes from the signed-in user, never from the request.
- Every query filters by it. Another organization's data answers 404, as if it didn't exist.
- Foreign keys on tasks include the organization, so PostgreSQL itself refuses a task that links two of them.
- The user is reloaded on every request: a role change or a sign-out applies to tokens already issued.
- A route that declares no permission answers 403.

## Errors

| Status | When |
| --- | --- |
| 400 | Invalid or unknown fields, or a malformed id |
| 401 | Missing or invalid token, or wrong credentials |
| 403 | The role or ownership doesn't allow it |
| 404 | Not found, or in another organization |
| 409 | Email or project name in use, or the task was claimed or reassigned first |
| 422 | The assignee isn't in the organization |
| 429 | More than 10 sign-ups or sign-ins in a minute from one IP |

## Tests

```bash
npm test             # unit
npm run test:cov     # unit, with the 80% coverage gate
npm run test:e2e     # against PostgreSQL; needs npm run dc:up
```

The e2e tests create and migrate their own database, `wizdaa_test`. Set `TEST_DATABASE_URL` to use another.

## Change the database

```bash
# edit src/prisma/contract.prisma, then:
npm run contract:emit
npx prisma migration plan --name what-changed
npx prisma db migrate
```

## Before production

- Rate limits are counted in memory, per instance and per IP. Use shared storage with several instances, and set Express's `trust proxy` behind a load balancer.
- There are no refresh tokens: users sign in again after an hour. Sign-out revokes one token, not the user's other sign-ins.
- To send traces and errors to [NestJS Observe](https://observe.nestjs.com), run `npx @nestjs/observe link`.
