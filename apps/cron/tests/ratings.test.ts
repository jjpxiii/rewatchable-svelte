import * as path from "https://deno.land/std@0.166.0/path/mod.ts";
import {
  assert,
  assertEquals,
} from "https://deno.land/std@0.166.0/testing/asserts.ts";
import ComputeScenarioRating, {
  computeRawTotalRatingV1,
  normalizeTotalRating,
} from "../ratings.ts";
import { computeRatingV2 } from "../ratings-v2.ts";
import type { GameStats } from "../../shared/types.ts";

Deno.test("compute rating for a good match", async () => {
  const json = await Deno.readTextFile(
    path.join(Deno.cwd(), "tests", "assets/1.json"),
  );

  assertEquals(ComputeScenarioRating(JSON.parse(json)).scenarioRating, 1);
});

Deno.test("compute rating for a lopsided match", async () => {
  const json = await Deno.readTextFile(
    path.join(Deno.cwd(), "tests", "assets/2.json"),
  );

  assertEquals(ComputeScenarioRating(JSON.parse(json)).scenarioRating, 0);
});

Deno.test("compute rating for a spectacular match", async () => {
  const json = await Deno.readTextFile(
    path.join(Deno.cwd(), "tests", "assets/3.json"),
  );

  assertEquals(ComputeScenarioRating(JSON.parse(json)).scenarioRating, 3);
});

Deno.test("compute rating for a balanced match", async () => {
  const json = await Deno.readTextFile(
    path.join(Deno.cwd(), "tests", "assets/4.json"),
  );

  assertEquals(ComputeScenarioRating(JSON.parse(json)).scenarioRating, 0);
});

Deno.test("normalize V1 and V2 totals to the 1–100 scale", () => {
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
