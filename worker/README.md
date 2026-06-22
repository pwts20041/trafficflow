# Deprecated — do not use

This folder contains an **obsolete worker** from an earlier architecture.

The production worker is:

- `web/src/worker/index.ts`
- Started via `npm run worker` or Docker `web/Dockerfile.worker`

Using this package can produce incorrect counts and skip safety guards.
