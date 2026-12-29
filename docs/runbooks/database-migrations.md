# Database migrations

Migrations reach the hosted databases only through GitHub Actions. Do not run `supabase db push` from a PC.

| Change lands on | Workflow | Database |
|---|---|---|
| `main` | `.github/workflows/supabase-staging.yml` | staging (`Manasik OS`) |
| `production` | `.github/workflows/supabase-production.yml` | production (`ManasikOS Production`) |

## One-time setup

In GitHub, under Settings > Environments, create `supabase-staging` and `supabase-production`. Add these three secrets to each, with that database's values:

| Secret | Where to get it |
|---|---|
| `SUPABASE_ACCESS_TOKEN` | Supabase dashboard > Account > Access Tokens |
| `SUPABASE_PROJECT_ID` | Project Settings > General > Reference ID |
| `SUPABASE_DB_PASSWORD` | The database password of that project (Project Settings > Database) |

On each environment, limit "Deployment branches" to its own branch (`main` or `production`). On `supabase-production`, add yourself under "Required reviewers" if your GitHub plan offers it, so a production migration waits for approval.

## Everyday use

1. Add a new file to `supabase/migrations/`. Never edit one that has been applied.
2. Open a pull request into `main`. The database tests build an empty database from every migration.
3. Merge: staging is migrated.
4. Open a pull request from `main` into `production` and merge: production is migrated.

Vercel deploys the app at the same moment the workflow runs, so a migration must not break the version already running, and new code should cope with the column or function being a minute late.

To run a workflow again, use Actions > the workflow > Run workflow, choosing its own branch.

## If a run fails

`db push` stops at the first failing file; files before it stay applied. Fix it with a new commit and merge again.

"Remote migration versions not found in local migrations directory" means the database's history holds a version with no file, usually because someone applied SQL from the dashboard or a tool. Correct the history before running again.
