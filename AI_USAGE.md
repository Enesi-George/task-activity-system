# AI Usage

This document describes how AI tooling was used during the development of this assessment.

---

## Tool Used

**Claude (Anthropic)** — used as an AI pair-programmer via the Claude Code CLI.

---

## What AI Helped With

### 1. Architecture planning
I described the requirements and asked Claude to propose a full file structure and module breakdown before writing any code. This saved significant upfront planning time and surfaced the Redis dual-role design (caching + Pub/Sub) as an explicit architecture decision rather than an afterthought.

### 2. Boilerplate scaffolding
NestJS modules, guards, strategies, and decorators follow repetitive patterns. AI generated the initial structure for:
- JWT Passport strategy (`jwt.strategy.ts`)
- `JwtAuthGuard` wrapper
- `@CurrentUser()` param decorator
- Global `HttpExceptionFilter`
- Prisma module/service pattern

### 3. Docker setup
The multi-stage `Dockerfile` and `docker-compose.yml` with health checks were corrected by AI-generated and verified manually.

### 4. Postman collection
AI generated the full `postman_collection.json` covering all endpoints (Register, Login, Create Task, List Tasks, List Tasks with filter, Update Task, Update Task mark completed). It included:
- Collection-level Bearer auth wired to `{{token}}`
- Post-response test scripts on Register and Login that auto-save `access_token` → `{{token}}`
- Post-response test script on Create Task that auto-saves `id` → `{{task_id}}`
- Inline example responses for every request
- A disabled `status` query param on List Tasks for easy toggling

---

## What I Verified and Corrected

### Schema relationship
The initial schema did not include a `User ↔ Task` relationship. I caught this and directed the AI to add a `createdBy` foreign key so tasks are properly owned by authenticated users — a more realistic and demonstrable design.

### Redis subscriber isolation
I confirmed the decision to use **two separate ioredis connections** (one for cache/publish, one for subscribe). A single connection in subscribe mode cannot issue other Redis commands — missing this would cause runtime errors. The AI implemented it correctly once I confirmed the constraint.

### Cache invalidation scope
The initial cache key used `tasks:list` as a single key. I changed it to a pattern-keyed approach (`tasks:list:page=X:limit=Y:status=Z`) with `delByPattern` on writes, so paginated and filtered results are all invalidated properly on any mutation.


---

## What AI Did NOT Do

- Make architectural trade-off decisions — those were mine (e.g. choosing Pub/Sub over socket adapter scaling, UUID keys, stateless JWT)
- Review business logic correctness — I read and validated every service method
- Write the README trade-offs table — that reflects my own reasoning
