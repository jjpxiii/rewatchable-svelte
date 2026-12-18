import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { test } from "node:test";
import worker from "../index.ts";

function openTestDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../migrations/0001_game_stats.sql", import.meta.url), "utf8"));
  const database = {
    prepare(sql: string) {
      return {
        bind(...args: SQLInputValue[]) {
          return {
            run: () => sqlite.prepare(sql).run(...args),
            all: async () => ({ results: sqlite.prepare(sql).all(...args) }),
          };
        },
      };
    },
    async batch(statements: { run(): unknown }[]) {
      sqlite.exec("BEGIN");
      try {
        const results = statements.map((statement) => statement.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return { sqlite, DB: database as unknown as D1Database };
}

function scoreboard(type: number, week: number, ids: string[] = []) {
  return Response.json({
    season: { year: 2026, type },
    week: { number: week },
    events: ids.map((id) => ({ id, week: { number: week } })),
  });
}

function finishedGame() {
  return Response.json({
    header: { competitions: [{ status: { type: { completed: true } } }] },
    drives: { previous: [{ plays: [{
      text: "Rush for 18 yards",
      period: { number: 4 },
      type: { id: "5", abbreviation: "RUSH" },
      statYardage: 18,
      awayScore: 13,
      homeScore: 14,
    }] }] },
  });
}

test("reconciles an already known regular-season week and a postseason week with the same number", async (t) => {
  const { sqlite, DB } = openTestDatabase();
  t.after(() => sqlite.close());
  sqlite.exec("INSERT INTO game_stats (event_id, season, week, status, payload) VALUES ('known', 2026, 1, 'complete', '{}')");

  t.mock.method(globalThis, "fetch", async (input: string) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/summary")) return finishedGame();
    if (!url.search) return scoreboard(3, 2, ["current"]);
    assert.equal(url.searchParams.get("dates"), "2026");
    const type = Number(url.searchParams.get("seasontype"));
    const week = Number(url.searchParams.get("week"));
    if (type === 2 && week === 1) return scoreboard(2, 1, ["known", "previously-missed"]);
    if (type === 3 && week === 1) return scoreboard(3, 1, ["playoff"]);
    if (type === 2 && week === 2) return scoreboard(3, 2, ["wrong-phase"]);
    return scoreboard(type, week);
  });

  await worker.scheduled({} as ScheduledController, { DB });
  const rows = sqlite.prepare("SELECT event_id, status FROM game_stats ORDER BY event_id").all();
  assert.deepEqual(rows.map(({ event_id, status }) => [event_id, status]), [
    ["current", "complete"],
    ["known", "complete"],
    ["playoff", "complete"],
    ["previously-missed", "complete"],
  ]);
  assert.equal(sqlite.prepare("SELECT payload FROM game_stats WHERE event_id = 'known'").get()?.payload, "{}");
});

test("persists successful games on both sides of a failure and still processes pending games if discovery fails", async (t) => {
  const { sqlite, DB } = openTestDatabase();
  t.after(() => sqlite.close());
  sqlite.exec(`INSERT INTO game_stats (event_id, season, week, status, updated_at) VALUES
    ('a', 2026, 1, 'pending', '2000-01-01'),
    ('b', 2026, 1, 'pending', '2000-01-01'),
    ('c', 2026, 1, 'pending', '2000-01-01'),
    ('d', 2026, 1, 'pending', '2000-01-01')`);
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (input: string) => {
    const url = new URL(input);
    if (url.pathname.endsWith("/scoreboard")) return new Response(null, { status: 503 });
    const id = url.searchParams.get("event");
    if (id === "b") throw new Error("network error");
    if (id === "d") return new Response(null, { status: 404 });
    return finishedGame();
  });

  await assert.rejects(worker.scheduled({} as ScheduledController, { DB }), /2 errors/);
  const rows = sqlite.prepare("SELECT event_id, status, updated_at FROM game_stats ORDER BY event_id").all();
  assert.deepEqual(rows.map(({ event_id, status }) => [event_id, status]), [
    ["a", "complete"], ["b", "pending"], ["c", "complete"], ["d", "pending"],
  ]);
  assert.ok(rows.every(({ updated_at }) => updated_at !== "2000-01-01"));
});
