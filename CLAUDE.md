# Repository guide

## Architecture

The repository contains a SvelteKit site in `apps/web`, a Cloudflare scheduled
Worker in `apps/cron`, and shared game types in `apps/shared`.

The cron runs at 07:00 UTC. It reads the current NFL week from ESPN, stores
discovered events as pending D1 rows, and retries pending games until ESPN
reports play-by-play availability. Completed game statistics and versioned
ratings are stored as JSON payloads in D1.

The static-site workflow runs at 12:00 UTC. It exports completed D1 rows to
`apps/web/.generated/games.json`, builds the SvelteKit site with
`adapter-static`, and deploys the generated assets. Game and season routes
prerender from the snapshot. The site has no account or runtime database
features; the watch list is saved in browser local storage.

## Commands

Run from the repository root:

```sh
pnpm dev
pnpm check
pnpm build
pnpm --filter data-cron dev
pnpm --filter data-cron run deploy
pnpm --filter data-cron migrate:remote
```

Without a generated D1 snapshot, local web development uses sample game data.
The production workflow sets `REQUIRE_D1_SNAPSHOT=1` so a missing export fails
the build.

## Data and deployment

- `apps/cron/wrangler.jsonc` defines the scheduled Worker and its D1 binding.
- `apps/cron/migrations` contains SQL migrations applied by Wrangler.
- Root `wrangler.jsonc` deploys the static files from `apps/web/build`.
- `.github/workflows/static-site.yml` exports data, builds, and deploys daily.
- Do not remove historical migrations that may already have been applied to
  the remote D1 database.
