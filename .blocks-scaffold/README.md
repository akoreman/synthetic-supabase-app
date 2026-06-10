# KIT Application

Full-stack TypeScript application with the AWS Starter Kit (KIT).

## For Coding Agents

**CRITICAL: Always read documentation from `node_modules/@aws-blocks/blocks/README.md` to understand the Building Block system and available APIs.**

**After making code changes, always run `npm run typecheck` to verify TypeScript types are correct.**

## Documentation Location

**All KIT documentation is in `node_modules/@aws-blocks/blocks/README.md`:**

The KIT package handles infrastructure, backend logic, APIs, storage, authentication, and more through Building Blocks. Read the README to discover available Building Blocks and their usage.

## For Humans

**Hover in IDE:** Import a Building Block and hover over it to see comprehensive docstrings with usage, best practices, and performance characteristics.

## Commands

```bash
npm run typecheck   # Check TypeScript types (run after code changes)
npm run dev         # Local dev (long-running - use background job)
npm run sandbox     # Deploy to AWS sandbox
npm run deploy      # Deploy to production
```

## Console Shortcuts

When the dev server is running, these paths provide quick access:

| Path | Description |
|------|-------------|
| `/aws-blocks/dashboard` | CloudWatch Dashboard (redirects to AWS console when deployed) |
| `/aws-blocks/settings` | App settings — locally in `.bb-data/settings/{id}/value.json` |
| `/aws-blocks/resources` | Tables, buckets, queues — locally in `.bb-data/` |

> **Deploy note:** `npm run deploy` currently expects a `.env.production` file (or a `SUPABASE_DB_URL` env var), even if your app uses only DistributedTable/DynamoDB and no SQL Database. If you have no SQL database, do NOT put a placeholder `*_DB_URL`/`*_CONNECTION_STRING` value (it will fail validation) — provide a real connection string only if you use a SQL Database block. (A fix to make this optional for DynamoDB-only apps is tracked separately.)


## Local dev vs Sandbox vs Deploy (process model)

| Command | Backend | Frontend | API URL the client uses |
|---------|---------|----------|-------------------------|
| `npm run dev` | Local RPC dev server on http://localhost:3001 (`dev:server`) | Vite on http://localhost:3000 (`dev:client`) | Local server (`http://localhost:3001`) |
| `npm run sandbox` | Deployed to AWS, then `cdk watch --hotswap` keeps it in sync | Local Vite on http://localhost:3000 | The **deployed** API Gateway URL (local-frontend + deployed-backend hybrid) |
| `npm run deploy` | Deployed to AWS | Deployed to AWS hosting | The deployed API Gateway URL |

`npm run dev` starts **two** processes via `concurrently` — the RPC dev server (`dev:server`) and the Vite frontend (`dev:client`) — on distinct ports (3001 and 3000), so they never collide. `npm run sandbox` does **not** start the local RPC server; it points the local Vite server at the deployed API Gateway URL.

The client resolves its API URL via, in order: the `KIT_API_URL` env var, the `KIT_CONFIG` env var, the `.blocks-sandbox/config.json` file (Node), or `GET /.blocks-sandbox/config.json` from the web root (browser). See [Wiring a custom (non-scaffold) frontend](#wiring-a-custom-non-scaffold-frontend) for details.

### RPC endpoint (local dev)

```bash
# The dev server's RPC endpoint is JSON-RPC 2.0 at POST /aws-blocks/api:
curl -X POST http://localhost:3001/aws-blocks/api \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","method":"api.greet","params":["World"],"id":1}'
# method = "<namespace>.<methodName>" (namespace = first arg of ApiNamespace); params = positional array.
# Errors return HTTP 200 with an {"error":{...}} body (JSON-RPC), not a non-2xx status.
```

## Architecture

- **Backend:** `aws-blocks/index.ts` - Define APIs and Building Blocks
- **Frontend:** `src/index.ts` - Import backend APIs directly (type-safe)
- **Infrastructure:** Inferred from code, works locally and on AWS

**Read `node_modules/@aws-blocks/blocks/README.md` for complete documentation.**

## Wiring a custom (non-scaffold) frontend

If you wire your own frontend (not the scaffolded one), the imported `aws-blocks` client finds the API URL via, in order: the `KIT_API_URL` env var, the `KIT_CONFIG` env var (JSON), a `.blocks-sandbox/config.json` file (Node), or `GET /.blocks-sandbox/config.json` from the web root (browser). Serve that file (shape `{ "apiUrl": "https://...", "environment": "production" }`) at your web root, or set `KIT_API_URL`, so the client can resolve the endpoint.
