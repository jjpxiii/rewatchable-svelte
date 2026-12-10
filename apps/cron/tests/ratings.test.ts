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
