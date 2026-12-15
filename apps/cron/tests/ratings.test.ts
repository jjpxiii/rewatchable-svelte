import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ComputeScenarioRating, {
  computeRawTotalRatingV1,
  normalizeTotalRating,
} from "../ratings.ts";
import { computeRatingV2 } from "../ratings-v2.ts";
import { computeRatingV4 } from "../ratings-v4.ts";
import type { GameStats } from "../../shared/types.ts";

const asset = (name: string): unknown =>
  JSON.parse(
    readFileSync(join(dirname(fileURLToPath(import.meta.url)), "assets", name), "utf8"),
  );

test("compute rating for a good match", () => {
  assert.equal(ComputeScenarioRating(asset("1.json") as Parameters<typeof ComputeScenarioRating>[0]).scenarioRating, 1);
});

test("compute rating for a lopsided match", () => {
  assert.equal(ComputeScenarioRating(asset("2.json") as Parameters<typeof ComputeScenarioRating>[0]).scenarioRating, 0);
});

test("compute rating for a spectacular match", () => {
  assert.equal(ComputeScenarioRating(asset("3.json") as Parameters<typeof ComputeScenarioRating>[0]).scenarioRating, 3);
});

test("compute rating for a balanced match", () => {
  assert.equal(ComputeScenarioRating(asset("4.json") as Parameters<typeof ComputeScenarioRating>[0]).scenarioRating, 0);
});

test("normalize V1 and V2 totals to the 1–100 scale", () => {
  const gameStats = {
    offense: {
      offensiveBigPlays: 8,
      offensiveExplosivePlays: 3,
      explosiveRate: 0.04,
      totalPlays: 100,
      totalPoints: 56,
      totalYards: 720,
      totalYardsPerAttempt: 5.5,
      totalPassYards: 450,
      totalPassYardsPerAttempt: 7,
      totalRushYards: 270,
      totalRushYardsPerAttempt: 4,
      homeQBR: 110,
      awayQBR: 120,
    },
    defense: {
      punts: 6,
      sacks: 3,
      interceptions: 1,
      defensiveTds: 0,
      fumbleRecs: 1,
      blockedKicks: 0,
      safeties: 0,
      specialTeamsTd: 0,
      goalLineStands: 0,
    },
    scenario: { scenarioRating: 2 },
  } as GameStats;

  const v1Total = normalizeTotalRating(computeRawTotalRatingV1(gameStats));
  const v2Total = computeRatingV2(gameStats, [
    { homeWinPercentage: 0.2, sequenceNumber: 1 },
    { homeWinPercentage: 0.8, sequenceNumber: 2 },
  ]).totalRating;

  assert(v1Total >= 1 && v1Total <= 100);
  assert(v2Total >= 1 && v2Total <= 100);
  assert(normalizeTotalRating(20) > normalizeTotalRating(10));
});

const v4Stats = (
  overrides: {
    margin?: number;
    homeQBR?: number;
    awayQBR?: number;
    totalPoints?: number;
    totalYardsPerAttempt?: number;
  } = {},
) =>
  ({
    offense: {
      totalPoints: overrides.totalPoints ?? 65,
      totalYardsPerAttempt: overrides.totalYardsPerAttempt ?? 7,
      homeQBR: overrides.homeQBR ?? 120,
      awayQBR: overrides.awayQBR ?? 115,
    },
    defense: {},
    scenario: { marginOfVictory: overrides.margin ?? 3 },
  }) as unknown as GameStats;

const play = (
  id: number,
  period: number,
  clock: string,
  homeScore: number,
  awayScore: number,
  extra: { type?: string; abbr?: string; yards?: number } = {},
) => ({
  id: String(id),
  period: { number: period },
  clock: { displayValue: clock },
  homeScore,
  awayScore,
  statYardage: extra.yards ?? 0,
  type: { abbreviation: extra.abbr ?? "RUSH", id: extra.type ?? "3" },
});

test("v4 rates a walk-off comeback thriller highly", () => {
  const plays = [
    play(1, 1, "10:00", 0, 7),
    play(2, 2, "5:00", 7, 14, { abbr: "REC", yards: 45 }),
    play(3, 3, "8:00", 14, 14),
    play(4, 4, "6:00", 14, 21),
    play(5, 4, "2:30", 21, 21, { abbr: "REC", yards: 30 }),
    play(6, 4, "0:45", 28, 21, { abbr: "REC", yards: 42 }),
  ];
  const probabilities = [
    { homeWinPercentage: 0.05, playId: "1" },
    { homeWinPercentage: 0.3, playId: "2" },
    { homeWinPercentage: 0.5, playId: "3" },
    { homeWinPercentage: 0.25, playId: "4" },
    { homeWinPercentage: 0.55, playId: "5" },
    // Filler points simulate a full-length game (~180 WP entries in real data).
    ...Array.from({ length: 140 }, (_, i) => ({
      homeWinPercentage: i % 2 ? 0.45 : 0.6,
      playId: `f${i}`,
    })),
    { homeWinPercentage: 0.97, playId: "6" },
  ];
  const result = computeRatingV4(v4Stats({ margin: 7 }), probabilities, plays);
  assert(result.rating >= 60, `expected >= 60, got ${result.rating}`);
  assert(result.components.comeback >= 5);
  assert(result.components.walkoffOvertime >= 2);
});

test("v4 caps early blowouts at 40 despite explosive offense", () => {
  const plays = [
    play(1, 1, "9:00", 14, 0, { abbr: "REC", yards: 50 }),
    play(2, 2, "4:00", 28, 3, { abbr: "RUSH", yards: 25 }),
    play(3, 3, "7:00", 38, 3, { abbr: "REC", yards: 60 }),
    play(4, 4, "5:00", 45, 10, { abbr: "REC", yards: 55 }),
  ];
  const probabilities = [
    { homeWinPercentage: 0.85, playId: "1" },
    { homeWinPercentage: 0.97, playId: "2" },
    { homeWinPercentage: 0.99, playId: "3" },
    { homeWinPercentage: 0.99, playId: "4" },
  ];
  const result = computeRatingV4(v4Stats({ margin: 35 }), probabilities, plays);
  assert(result.rating <= 40, `expected <= 40, got ${result.rating}`);
  // Only the first play was competitive (WP 0.85); later explosives excluded.
  assert.equal(result.components.competitiveExplosivePlays, 1);
});

test("v4 rates a close game with no quality offense low", () => {
  // Close throughout (WP always 0.4-0.6, one-score game) but 19 total
  // points, 4.3 yards/play, passer ratings 38/62: no watchable offense.
  const plays = [
    play(1, 1, "12:00", 0, 3),
    play(2, 2, "6:00", 3, 3),
    play(3, 3, "9:00", 3, 10),
    play(4, 4, "4:00", 10, 10),
    play(5, 4, "1:30", 10, 11),
  ];
  const probabilities = [
    { homeWinPercentage: 0.45, playId: "1" },
    { homeWinPercentage: 0.5, playId: "2" },
    { homeWinPercentage: 0.4, playId: "3" },
    { homeWinPercentage: 0.55, playId: "4" },
    { homeWinPercentage: 0.42, playId: "5" },
    // Filler points simulate a full-length game (~180 WP entries in real data).
    ...Array.from({ length: 140 }, (_, i) => ({
      homeWinPercentage: i % 2 ? 0.48 : 0.56,
      playId: `f${i}`,
    })),
  ];
  const result = computeRatingV4(
    v4Stats({ margin: 1, totalPoints: 19, totalYardsPerAttempt: 4.3, homeQBR: 38, awayQBR: 62 }),
    probabilities,
    plays,
  );
  assert.equal(result.components.offense, 0);
  assert(result.rating <= 40, `expected <= 40, got ${result.rating}`);
});
