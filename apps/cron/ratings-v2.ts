import type { GameStats } from "../shared/types.ts";
import { normalizeTotalRating } from "./ratings.ts";

export interface RatingV2 {
  offensiveRating: number;
  defensiveRating: number;
  scenarioRating: number;
  totalRating: number;
  rawTotalRating: number;
  components: {
    explosivePlayRateScore: number;
    bigPlayRateScore: number;
    points: number;
    yards: number;
    yardsPerPlayScore: number;
    quarterbackPlay: number;
    defensiveBigPlays: number;
    winProbabilityVolatility: number;
    lateWinProbabilityVolatility: number;
    lateCloseShare: number;
  };
}

type ProbabilityItem = {
  homeWinPercentage?: number;
  sequenceNumber?: string | number;
  secondsLeft?: number;
  period?: { number?: number };
  play?: { $ref?: string };
  playId?: string | number;
};

type PlayItem = {
  id?: string | number;
  $ref?: string;
  period?: { number?: number };
};

const finiteOrZero = (value: number | undefined): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const scoreOffense = (gameStats: GameStats) => {
  const offense = gameStats.offense;
  if (!offense) {
    return {
      score: 0,
      components: {
        explosivePlayRateScore: 0,
        bigPlayRateScore: 0,
        points: 0,
        yards: 0,
        yardsPerPlayScore: 0,
        quarterbackPlay: 0,
      },
    };
  }

  const totalPlays = finiteOrZero(offense.totalPlays);
  const explosivePlayRate = totalPlays > 0
    ? finiteOrZero(offense.offensiveExplosivePlays) / totalPlays
    : 0;
  const bigPlayRate = totalPlays > 0
    ? finiteOrZero(offense.offensiveBigPlays) / totalPlays
    : 0;
  const explosivePlayScore = explosivePlayRate >= 0.03 ? 1 : 0;
  const bigPlayScore = bigPlayRate >= 0.10 ? 1 : 0;
  const points = finiteOrZero(offense.totalPoints);
  const pointsScore = points > 75 ? 3 : points > 60 ? 2 : points > 50 ? 1 : 0;
  const yards = finiteOrZero(offense.totalYards);
  const yardsScore = yards > 1000 ? 2 : yards > 800 ? 1 : 0;
  const yardsPerPlay = finiteOrZero(offense.totalYardsPerAttempt);
  const yardsPerPlayScore = yardsPerPlay >= 6 ? 3 : yardsPerPlay >= 5 ? 1 : 0;
  const quarterbackPlay = [offense.homeQBR, offense.awayQBR].reduce(
    (sum, qbr) =>
      sum + (finiteOrZero(qbr) > 120 ? 1 : finiteOrZero(qbr) > 100 ? 0.5 : 0),
    0,
  );

  return {
    score: explosivePlayScore + bigPlayScore + pointsScore + yardsScore +
      yardsPerPlayScore + quarterbackPlay,
    components: {
      explosivePlayRateScore: explosivePlayScore,
      bigPlayRateScore: bigPlayScore,
      points: pointsScore,
      yards: yardsScore,
      yardsPerPlayScore,
      quarterbackPlay,
    },
  };
};

const scoreDefense = (gameStats: GameStats): number => {
  const defense = gameStats.defense;
  if (!defense) return 0;
  return (
    finiteOrZero(defense.defensiveTds) * 3 +
    finiteOrZero(defense.fumbleRecs) +
    finiteOrZero(defense.specialTeamsTd) * 3 +
    finiteOrZero(defense.interceptions) +
    finiteOrZero(defense.blockedKicks) +
    finiteOrZero(defense.safeties) +
    finiteOrZero(defense.goalLineStands)
  );
};

const itemId = (value: string | number | undefined): string | undefined => {
  if (value === undefined) return undefined;
  const match = String(value).match(/(\d+)(?:\?.*)?$/);
  return match?.[1];
};

export function computeScenarioRatingV2(
  rawProbabilities: ProbabilityItem[],
  rawPlays: PlayItem[] = [],
): {
  scenarioRating: number;
  components: Pick<
    RatingV2["components"],
    | "winProbabilityVolatility"
    | "lateWinProbabilityVolatility"
    | "lateCloseShare"
  >;
} {
  const periodByPlayId = new Map<string, number>();
  for (const play of rawPlays) {
    const id = itemId(play.id) ?? itemId(play.$ref);
    const period = play.period?.number;
    if (id && typeof period === "number") periodByPlayId.set(id, period);
  }

  const probabilities = rawProbabilities
    .map((item, index) => {
      const playId = itemId(item.playId) ?? itemId(item.play?.$ref);
      const period = item.period?.number ??
        (playId ? periodByPlayId.get(playId) : undefined);
      return {
        probability: item.homeWinPercentage,
        sequence: Number(item.sequenceNumber ?? index),
        period,
        secondsLeft: item.secondsLeft,
      };
    })
    .filter((item): item is typeof item & { probability: number } =>
      typeof item.probability === "number" && Number.isFinite(item.probability)
    )
    .sort((a, b) => a.sequence - b.sequence);

  let winProbabilityVolatility = 0;
  let lateWinProbabilityVolatility = 0;
  for (let index = 1; index < probabilities.length; index++) {
    const previous = probabilities[index - 1];
    const current = probabilities[index];
    const movement = Math.abs(current.probability - previous.probability);
    winProbabilityVolatility += movement;
    const isLate = current.period !== undefined
      ? current.period >= 4
      : current.secondsLeft !== undefined && current.secondsLeft <= 900;
    if (isLate) lateWinProbabilityVolatility += movement;
  }

  const lateItems = probabilities.filter((item) => {
    if (item.period !== undefined) return item.period >= 4;
    return item.secondsLeft !== undefined && item.secondsLeft <= 900;
  });
  const lateCloseShare = lateItems.length === 0
    ? 0
    : lateItems.filter((item) =>
      item.probability >= 0.1 && item.probability <= 0.9
    ).length /
      lateItems.length;

  // Keep the scenario component bounded: total movement drives the score, with
  // small additional credit for movement and meaningful uncertainty late.
  const scenarioRating = Math.min(
    10,
    winProbabilityVolatility * 1.5 +
      Math.min(2, lateWinProbabilityVolatility * 2) +
      lateCloseShare,
  );

  return {
    scenarioRating,
    components: {
      winProbabilityVolatility,
      lateWinProbabilityVolatility,
      lateCloseShare,
    },
  };
}

export function computeRatingV2(
  gameStats: GameStats,
  rawProbabilities: ProbabilityItem[],
  rawPlays: PlayItem[] = [],
): RatingV2 {
  const offense = scoreOffense(gameStats);
  const defensiveRating = scoreDefense(gameStats);
  const scenario = computeScenarioRatingV2(rawProbabilities, rawPlays);
  const rawTotalRating = offense.score * 1.5 + defensiveRating * 0.5 +
    scenario.scenarioRating;

  return {
    offensiveRating: offense.score,
    defensiveRating,
    scenarioRating: scenario.scenarioRating,
    totalRating: normalizeTotalRating(rawTotalRating),
    rawTotalRating,
    components: {
      ...offense.components,
      defensiveBigPlays: defensiveRating,
      ...scenario.components,
    },
  };
}
