# Database migrations

Migrations reach the hosted databases only through GitHub Actions. Do not run `supabase db push` from a PC.

| You open a pull request | Workflow | What happens |
|---|---|---|
| your branch into `main` | `supabase-staging.yml` | Migrations are tested on an empty database, then applied to staging |
| `main` into `production` | `supabase-production.yml` | Waits for an admin's approval, then applies to production |

Both run again on every new commit to the pull request. Migrations are applied while the pull request is still open, not when it is merged.

## One-time setup

GitHub, Settings > Environments. `supabase-staging` and `supabase-production` each need the secrets `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_ID` and `SUPABASE_DB_PASSWORD`.

On `supabase-production`, tick **Required reviewers** and add the admins who may approve. The workflow refuses to run without this.
Leave "Deployment branches and tags" at "No restriction": pull request runs use `refs/pull/...`, which a branch rule would block.

Vercel, project `manasik-os-staging`, Settings > Git > Ignored Build Step: `[ "$VERCEL_GIT_COMMIT_REF" = "production" ]`, so staging does not build the `production` branch.

## Everyday use

1. Branch from `main` and add a new file to `supabase/migrations/`, dated later than the newest one.
2. Open a pull request into `main`. Staging is migrated once the tests pass. Merge it.
3. Open a pull request with base `production` and compare `main`. Approve the run (Review deployments), check it passed, then merge.

## Because staging is migrated before the merge

- Once a migration has run on staging, never edit it, even on the same branch. Add another file.
- While branch A has an unmerged migration on staging, branch B's run fails with "Remote migration versions not found". Merge A first, or bring A's file into B.
- Closing a pull request does not undo its migration. Write one that reverses it and merge that.
- A migration must not break the app version already running.

## If a run fails

`db push` stops at the first failing file; files before it stay applied. Fix it with a new migration or, if the failing file was never applied, correct that file.
