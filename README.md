# Poker Leak Tracker

An API that ingests Ignition poker hand histories, finds leaks with SQL stats,
and gives AI coaching on specific hands.

**Stack:** Bun · Hono · Zod · PostgreSQL + Drizzle · Vercel AI SDK

## Getting started

```sh
bun install
bun run dev   # http://localhost:3000
```

## Roadmap

- [x] Setup: Bun + Hono scaffold, Cursor rules, GitHub
- [x] Slice 1: Zod hand schema + in-memory POST/GET /hands + bun tests ← current
- [ ] Slice 2: Docker Postgres + Drizzle schema, replace in-memory store
- [ ] Slice 3: Ignition text parser, async ingestion jobs, dedup on hand ID
- [ ] Slice 4: SQL leak stats (VPIP, PFR, positional bb/100) + indexes
- [ ] Slice 5: AI coach: POST /hands/:id/analyze with a Zod coaching schema
- [ ] Slice 6: Vector search (pgvector) for similar spots
- [ ] Slice 7: Eval suite with cost and latency logging
