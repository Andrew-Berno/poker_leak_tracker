[![Tests](https://github.com/Andrew-Berno/poker_leak_tracker/actions/workflows/test.yml/badge.svg)](https://github.com/Andrew-Berno/poker_leak_tracker/actions/workflows/test.yml)

# Poker Leak Tracker

An API that ingests Ignition poker hand histories, finds leaks with SQL stats, and gives AI coaching on specific hands. Status: ingestion and stats are complete (an Ignition parser, idempotent background imports, and VPIP/PFR/bb/100 by position). Leak detection and AI coaching are in progress; see the roadmap.

**Stack:** Bun · Hono · Zod · PostgreSQL + Drizzle · Vercel AI SDK

## Getting started

```sh
docker compose up -d
bun install
bunx drizzle-kit push
bun run dev
curl -X POST localhost:3000/imports -H "Content-Type: text/plain" --data-binary @fixtures/ignition/session-2026-11-15.txt
# {"jobId":"51093940-..."}

curl localhost:3000/imports/<jobId>
# {"status":"done","total":62,"imported":62,"duplicates":0,"failures":[],...}

# in a second terminal:
curl localhost:3000/stats
# {"overall":{"hands":62,"vpip":37.1,"pfr":27.4,"bbPer100":-18.87},"byPosition":[...]}
```

## Design Decisions

Money as integer cents: Binary floats can't represent most decimals exactly (0.1 + 0.2 !== 0.3), which breaks equality checks and leads to errors accumulating over thousands of hands. To remedy this, every amount is stored as whole cents (150 = $1.50), and the parser reads digits instead of calling parseFloat. Formatting as dollars is left to whatever displays the data.

All-in as bet/call/raise + isAllIn: Going all-in isn't a different action -- it's a bet, call, or raise that happens to use the whole stack. Keeping the real action type (bet, call, or raise) means stats like raise frequency will count all-ins without special cases, and the isAllIn flag allows those spots to be queried. Ignition logs shoves as a bare "All-in", so the parser classifies each one from a per-street chip count (e.g., a shove for more than the current bet is recorded as a raise).

Idempotent imports: Re-importing a file, or retrying a crashed import never double-counts a hand -- Ignition's hand ID is the primary key, so repeats are skipped and reported as duplicates (201 vs 200 on POST /hands). Each hand and its actions are written in one transaction, so a hand is never partially stored.

Per-hand error reporting: One malformed hand shouldn't lead to the rejection of hundreds of good ones. Each hand is parsed and validated on its own -- good hands are saved, and the response lists which hands failed and why, so the user can fix or ignore those if they wish. A database error is different since it isn't caused by the file's contents, so it stops the import with a 500. Hands saved before the error stay saved, and a retry skips them as duplicates.

## Roadmap

- [x] Setup: Bun + Hono scaffold, Cursor rules, GitHub
- [x] Slice 1: Zod hand schema + in-memory POST/GET /hands + bun tests
- [x] Slice 2: Docker Postgres + Drizzle schema, replace in-memory store
- [x] Slice 3: Ignition text parser, async ingestion jobs, dedup on hand ID
- [ ] Slice 4: SQL leak stats (VPIP, PFR, positional bb/100) + indexes ← current
- [ ] Slice 5: AI coach: POST /hands/:id/analyze with a Zod coaching schema
- [ ] Slice 6: Vector search (pgvector) for similar spots
- [ ] Slice 7: Eval suite with cost and latency logging
