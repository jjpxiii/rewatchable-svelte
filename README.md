# Rewatchable Games

An NFL game browser that ranks games by how compelling they were to watch.

## Data flow

- The Cloudflare Worker in `apps/cron` runs at 07:00 UTC each day, discovers the current NFL week from ESPN, and retries pending events.
- Once ESPN reports play-by-play, the worker analyzes the game and upserts its statistics and versioned ratings into D1.
- The GitHub Actions workflow runs later each day, reads completed games from D1, builds the static SvelteKit site, and deploys the assets to Cloudflare Workers.
- Favorites are stored locally in each browser. The site does not require accounts or make runtime database requests.

## Local development

```sh
pnpm install
pnpm dev
```

When no generated D1 snapshot exists, the site uses sample game data for local development.

## D1 setup

The cron Worker uses the D1 binding in `apps/cron/wrangler.jsonc`. Apply the SQL migration and deploy the scheduled Worker with:

```sh
pnpm --filter data-cron migrate:remote
pnpm --filter data-cron run deploy
```

The daily GitHub Actions workflow requires a `CLOUDFLARE_API_TOKEN` repository secret with permission to query D1 and deploy Workers. It runs at 12:00 UTC, after the 07:00 UTC game sync.
