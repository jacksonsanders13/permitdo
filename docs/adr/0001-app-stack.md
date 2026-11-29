# ADR 0001: App stack: Next.js + Supabase on plain Windows

- **Status:** Accepted
- **Date:** 2026-11-28
- **Decides:** Open decision D5 in [0001-mvp-scope.md](../specifications/0001-mvp-scope.md)

## Context
- The owner develops on Windows and doesn't want WSL. Open SaaS (Wasp) needs WSL on Windows, so it was dropped.
- The owner chose Supabase for the database (project `permitdo`, ref `vkjuhtekhzfpsdcvvqbw`, us-west-2).
- The domain model ([0002](../specifications/0002-domain-model.md)) puts tenant isolation and approval guards in the database (RLS + security-definer commands), so the app layer can stay thin.

## Decision
- **Web app:** Next.js 16 (App Router, TypeScript, Tailwind) in `web/`, on Node.js 26 LTS.
- **Data, auth, files:** Supabase Postgres, Supabase Auth, Supabase Storage. Schema is managed as SQL migrations in `supabase/migrations/`.
- **Rules engine:** a pure TypeScript module in `web/src/domain/rules/` with no I/O, unit-tested with Vitest. The server runs it and writes check runs and findings using the service role. Browsers never write verdicts.
- **AI (slice S3, later):** behind one provider adapter. It writes only to `extracted_fields` and `replies` drafts.

## Consequences
- Runs natively on Windows; no Linux layer.
- The database enforces security even if app code has a bug, but business rules live in two places (TypeScript engine and SQL guards). The SQL guards only check *that* a clean, current check run exists; *what* passes is decided only in TypeScript.
- Supabase lock-in is moderate: Postgres, RLS and SQL migrations are portable, while Auth and Storage would need replacing.
- us-west-2 adds some latency for Florida users. Acceptable for the MVP; moving region later means a new project.
