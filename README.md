# Task Activity System

A real-time task management backend built for the Xanadu Digital Backend Engineer assessment.

---

## Stack

| | |
|---|---|
| **Runtime** | Node.js + NestJS (TypeScript) |
| **Database** | PostgreSQL via Prisma ORM |
| **Cache / Pub-Sub** | Redis (ioredis) |
| **Real-time** | Socket.io WebSocket gateway |
| **Auth** | JWT (stateless, Bearer token) |
| **Infra** | Docker + Docker Compose |

---

## How It Works

```
POST /tasks or PATCH /tasks/:id
  → JwtAuthGuard
  → TasksService
      → Prisma       — write to PostgreSQL
      → Redis        — invalidate cache
      → Redis        — publish to "task-events" channel

"task-events" channel
  → TasksGateway     — subscribed on startup
      → socket.emit("task-update") to ALL connected clients
```

**Why Redis for both caching and Pub/Sub?**

- **Cache** — `GET /tasks` results are cached for 60 seconds and invalidated on every write, keeping the database free from repeated read load.
- **Pub/Sub** — WebSocket events are routed through Redis so that in a multi-instance deployment, every app instance broadcasts the event to its own connected clients. An in-memory emitter would only reach clients on the same instance.

---

## Setup

### Docker (recommended)

```bash
cp .env.example .env
docker compose up --build -d
docker compose exec app npx prisma migrate deploy
```
#### To check server log
docker compose logs app -f


App available at `http://localhost:3021`

### Local

Prerequisites: Node 20+, PostgreSQL on port `5433`, Redis on port `6380`

```bash
npm install
cp .env.example .env
npm run prisma:migrate
npm run start:dev
```

---

## API Reference

Import `postman_collection.json` into Postman for a fully pre-wired collection with auto token saving.

All `/tasks` endpoints require `Authorization: Bearer <token>`.


## Verifying Real-Time Events

Open two terminals:

**Terminal 1** — listen for WebSocket events:
```bash
node ws-listen.js
```

**Terminal 2** — trigger an event via Postman or curl:
```bash
curl -X POST http://localhost:3021/tasks \
  -H "Authorization: Bearer TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Test real-time","status":"PENDING"}'
```

Terminal 1 will immediately print the event — proving the full flow end to end.

## Design Decisions

| Decision | Reason | Trade-off |
|---|---|---|
| Redis Pub/Sub for real-time | Works across multiple app instances | Extra network hop vs in-process emit |
| Redis cache on `GET /tasks` | Reduces DB load on frequent reads | Up to 60s stale data |
| Prisma `$transaction` for list + count | Consistent pagination totals | Slight overhead vs two separate queries |
| Stateless JWT auth | No session store required | Tokens can't be revoked without a blocklist |
| UUID primary keys | Safe for distributed environments | Larger index than auto-increment |
| `createdBy` on Task | Realistic ownership model | Requires auth for task creation |
