# Plans

Multi-step plans and their task lists. A single feature or fix gets a `TASK-###` file in [`../tasks/`](../tasks/README.md) instead.

## Where files moved (2026-12-29)

Applied migrations are never edited, so comments in `supabase/migrations/` still name the old paths. Use this table to find a file they mention.

| Old path | New path |
|---|---|
| `lib/data/<file>` | `lib/data/<domain>/<file>` (same file name) |
| `utils/supabase/*` | `lib/supabase/*` |
| `components/<header, sidebar, logo, theme, notifications>` | `components/app-shell/` |
| `components/<page header, skeletons, error boundary, shared widgets>` | `components/shared/` |
| `app/vault/actions.ts` | `app/(main)/documents/vault-actions.ts` |
| `tests/departure-groups/*` | `lib/data/departure-groups/` and `scripts/audits/` |
| `tasks/plan.md`, `tasks/todo.md` | `docs/plans/supabase-scheduling-plan.md`, `-todo.md` |
| other `tasks/*` | `docs/plans/` |
| `docs/usages/inbox/*` | `docs/product/inbox/` |
| `docs/finance/*` | `docs/modules/finance-*.md` |
| `docs/custom-tasks/*` | `docs/tasks/custom/` |
| `tmp/pdfs/dashboard-reference/*` | `docs/ui/dashboard-reference/` |

## Domains in `lib/data`

| Folder | Files at the time of the move |
|---|---|
| `lib/data/ai/` | 5 |
| `lib/data/dashboard/` | 25 |
| `lib/data/departure-groups/` | 34 |
| `lib/data/documents/` | 7 |
| `lib/data/finance/` | 12 |
| `lib/data/inbox/` | 31 |
| `lib/data/leads/` | 24 |
| `lib/data/marketing/` | 9 |
| `lib/data/operations/` | 10 |
| `lib/data/packages/` | 3 |
| `lib/data/pilgrims/` | 7 |
| `lib/data/portals/` | 5 |
| `lib/data/reports/` | 9 |
| `lib/data/search/` | 1 |
| `lib/data/settings/` | 5 |
| `lib/data/suppliers/` | 3 |
| `lib/data/team/` | 4 |
| `lib/data/visa/` | 3 |
| `lib/data/whatsapp/` | 11 |
