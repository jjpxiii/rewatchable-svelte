import type { GameStats } from "../shared/types.ts";

export interface RatingV3 {
  rating: number;
  components: {
    offense: number;
    defense: number;
    scenario: number;
    scoring: number;
    yardsPerPlay: number;
    explosivePlays: number;
    bigPlays: number;
    quarterbackPlay: number;
    sacks: number;
    turnovers: number;
    defensiveImpact: number;
    winProbabilityVolatility: number;
    lateWinProbabilityVolatility: number;
    lateGameCloseness: number;
    leadChanges: number;
    lateLeadChanges: number;
    closeFinish: number;
    overtime: number;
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
  homeScore?: number;
  awayScore?: number;
};

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value));

const finiteOrZero = (value: number | undefined): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const scale = (
  value: number,
  minimum: number,
  maximum: number,
  points: number,
): number => clamp((value - minimum) / (maximum - minimum), 0, 1) * points;

const itemId = (value: string | number | undefined): string | undefined => {
  if (value === undefined) return undefined;
  return String(value).match(/(\d+)(?:\?.*)?$/)?.[1];
};

const scoreOffense = (gameStats: GameStats) => {
  const offense = gameStats.offense;
  const totalPlays = finiteOrZero(offense?.totalPlays);
  const explosiveRate = totalPlays > 0
    ? finiteOrZero(offense?.offensiveExplosivePlays) / totalPlays
    : 0;
  const bigPlayRate = totalPlays > 0
    ? finiteOrZero(offense?.offensiveBigPlays) / totalPlays
    : 0;
  const scoring = scale(finiteOrZero(offense?.totalPoints), 20, 75, 12);
  const yardsPerPlay = scale(
    finiteOrZero(offense?.totalYardsPerAttempt),
    3.5,
    8.5,
    7,
  );
  const explosivePlays = scale(explosiveRate, 0.01, 0.08, 7);
  const bigPlays = scale(bigPlayRate, 0.04, 0.18, 4);
  const quarterbackPlay = [offense?.homeQBR, offense?.awayQBR].reduce(
    (sum, rating) => sum + scale(finiteOrZero(rating), 75, 125, 2.5),
    0,
  );

  return {
    score: scoring + yardsPerPlay + explosivePlays + bigPlays + quarterbackPlay,
    components: {
      scoring,
      yardsPerPlay,
      explosivePlays,
      bigPlays,
      quarterbackPlay,
    },
  };
};

const scoreDefense = (gameStats: GameStats) => {
  const defense = gameStats.defense;
  const sacks = scale(finiteOrZero(defense?.sacks), 1, 10, 3);
  const turnoverCount = finiteOrZero(defense?.interceptions) +
    finiteOrZero(defense?.fumbleRecs);
  const turnovers = scale(turnoverCount, 1, 6, 7);
  const defensiveImpact = clamp(
    finiteOrZero(defense?.defensiveTds) * 3 +
      finiteOrZero(defense?.specialTeamsTd) * 3 +
      finiteOrZero(defense?.blockedKicks) * 2 +
      finiteOrZero(defense?.safeties) * 2 +
      finiteOrZero(defense?.goalLineStands),
    0,
    10,
  );

  return {
    score: sacks + turnovers + defensiveImpact,
    components: { sacks, turnovers, defensiveImpact },
  };
};

const scoreScenario = (
  gameStats: GameStats,
  rawProbabilities: ProbabilityItem[],
  rawPlays: PlayItem[],
) => {
  const periodByPlayId = new Map<string, number>();
  for (const play of rawPlays) {
    const id = itemId(play.id) ?? itemId(play.$ref);
    if (id && typeof play.period?.number === "number") {
      periodByPlayId.set(id, play.period.number);
    }
  }

  const probabilities = rawProbabilities
    .map((item, index) => {
      const playId = itemId(item.playId) ?? itemId(item.play?.$ref);
      return {
        probability: item.homeWinPercentage,
        sequence: Number(item.sequenceNumber ?? index),
        period: item.period?.number ??
          (playId ? periodByPlayId.get(playId) : undefined),
        secondsLeft: item.secondsLeft,
      };
    })
    .filter((item): item is typeof item & { probability: number } =>
      typeof item.probability === "number" && Number.isFinite(item.probability)
    )
    .sort((a, b) => a.sequence - b.sequence);

  let volatility = 0;
  let lateVolatility = 0;
  for (let index = 1; index < probabilities.length; index++) {
    const movement = Math.abs(
      probabilities[index].probability - probabilities[index - 1].probability,
    );
    volatility += movement;
    const current = probabilities[index];
    const isLate = current.period !== undefined
      ? current.period >= 4
      : current.secondsLeft !== undefined && current.secondsLeft <= 900;
    if (isLate) lateVolatility += movement;
  }

  const lateProbabilities = probabilities.filter((item) =>
    item.period !== undefined
      ? item.period >= 4
      : item.secondsLeft !== undefined && item.secondsLeft <= 900
  );
  const closeShare = lateProbabilities.length === 0
    ? 0
    : lateProbabilities.filter((item) =>
      item.probability >= 0.15 && item.probability <= 0.85
    ).length / lateProbabilities.length;

  let leadChangeCount = 0;
  let lateLeadChangeCount = 0;
  let lastLeader = 0;
  for (const play of rawPlays) {
    const homeScore = play.homeScore;
    const awayScore = play.awayScore;
    if (typeof homeScore !== "number" || typeof awayScore !== "number") {
      continue;
    }
    const leader = Math.sign(homeScore - awayScore);
    if (leader === 0) continue;
    if (lastLeader !== 0 && leader !== lastLeader) {
      leadChangeCount++;
      if ((play.period?.number ?? 0) >= 4) lateLeadChangeCount++;
    }
    lastLeader = leader;
  }

  const winProbabilityVolatility = scale(volatility, 0.3, 3.5, 14);
  const lateWinProbabilityVolatility = scale(lateVolatility, 0.1, 1.5, 10);
  const lateGameCloseness = closeShare * 5;
  const leadChanges = scale(leadChangeCount, 1, 5, 5);
  const lateLeadChanges = scale(lateLeadChangeCount, 1, 3, 5);
  const margin = gameStats.scenario?.marginOfVictory;
  const closeFinish = typeof margin === "number" && Number.isFinite(margin)
    ? margin <= 3 ? 3 : margin <= 7 ? 2 : margin <= 10 ? 1 : 0
    : 0;
  const overtime = rawPlays.some((play) => (play.period?.number ?? 0) > 4)
    ? 2
    : 0;

  return {
    score: winProbabilityVolatility + lateWinProbabilityVolatility +
      lateGameCloseness + leadChanges + lateLeadChanges + closeFinish +
      overtime,
    components: {
      winProbabilityVolatility,
      lateWinProbabilityVolatility,
      lateGameCloseness,
      leadChanges,
      lateLeadChanges,
      closeFinish,
      overtime,
    },
  };
};

/**
 * Rates a game from 1 (a low-event, decisive game) to 100 (a game with elite
 * offense, disruptive defense, and sustained late-game drama).
 */
export function computeRatingV3(
  gameStats: GameStats,
  rawProbabilities: ProbabilityItem[],
  rawPlays: PlayItem[] = [],
): RatingV3 {
  const offense = scoreOffense(gameStats);
  const defense = scoreDefense(gameStats);
  const scenario = scoreScenario(gameStats, rawProbabilities, rawPlays);

  return {
    rating: clamp(
      Math.round(1 + offense.score + defense.score + scenario.score),
      1,
      100,
    ),
    components: {
      offense: offense.score,
      defense: defense.score,
      scenario: scenario.score,
      ...offense.components,
      ...defense.components,
      ...scenario.components,
    },
  };
}
