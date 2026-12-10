import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const query = "SELECT payload FROM game_stats WHERE status = 'complete' ORDER BY season DESC, week DESC, event_id";
const output = execFileSync(
  "pnpm",
  [
    "--filter",
    "data-cron",
    "exec",
    "wrangler",
    "d1",
    "execute",
    "rewatchable-db",
    "--remote",
    "--json",
    "--command",
    query,
  ],
  { cwd: resolve(import.meta.dirname, "../../.."), encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
);

const parsed = JSON.parse(output);
const statements = Array.isArray(parsed) ? parsed : [parsed];
const rows = statements.flatMap((statement) => {
  if (statement.success === false) throw new Error("D1 snapshot query failed");
  return statement.results ?? [];
});
const games = rows.map(({ payload }) => JSON.parse(payload));
const destination = resolve(import.meta.dirname, "../.generated/games.json");

mkdirSync(resolve(destination, ".."), { recursive: true });
writeFileSync(destination, `${JSON.stringify(games)}\n`);
console.log(`Wrote ${games.length} games from D1 to the static build snapshot`);
