# Copilot instructions

## Learning mode
- I'm learning TypeScript. Never write complete files or features.
  Give a hint, a type signature, or a snippet of at most 10 lines, explain why, and let me write it.
- No `any` and no `as` casts. Get types from Zod with `z.infer<typeof schema>`.
- Stack: Bun, Hono, Zod, Drizzle with Postgres, Vercel AI SDK. Don't suggest other libraries.
- Stay on the current slice in README.md. Don't add auth, deployment, or extra features.
- When I paste code, review it like a strict senior engineer before suggesting anything new.

## Design decisions
- Import Zod as `import * as z from "zod"`. Name schemas `XSchema`, types `X = z.infer<typeof XSchema>`.
- Money is stored as integer cents, never floats.
- Positions, streets and action types are Zod enums with our own names, not Ignition's labels.
- Layers: routes → services → store. Only the store knows how data is saved.
- Zod validates at the boundary (requests, parsed files, AI output); code after it trusts the data.
- Ignition hands are anonymous: only the hero ("[ME]") is a real player across hands.
- Use `hono_zod_learning` only as a reference. Don't copy code from it.
