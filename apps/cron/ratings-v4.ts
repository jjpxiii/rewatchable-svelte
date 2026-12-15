import type { GameStats } from "../shared/types.ts";

export interface RatingV4 {
  rating: number;
  components: {
    drama: number;
    tension: number;
    highlights: number;
    offense: number;
    lateLeverage: number;
    weightedLeadChanges: number;
    comeback: number;
    closeFinish: number;
    walkoffOvertime: number;
    oneScoreShare: number;
    winProbCompetitiveShare: number;
    competitiveExplosivePlays: number;
    competitiveBigPlays: number;
    competitiveTurnovers: number;
    qbDuel: number;
    scoring: number;
    yardsPerPlay: number;
    offenseQualityGate: number;
    loserQualityBonus: number;
  };
}

type ProbabilityItem = {
  homeWinPercentage?: number;
  sequenceNumber?: string | number;
  period?: { number?: number };
  playId?: string | number;
};

type PlayItem = {
  id?: string | number;
  $ref?: string;
  period?: { number?: number };
  clock?: { displayValue?: string };
  homeScore?: number;
  awayScore?: number;
  statYardage?: number;
  scoringPlay?: unknown;
  type?: { abbreviation?: string; id?: string };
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

const clockSecondsLeft = (play: PlayItem): number | undefined => {
  const display = play.clock?.displayValue;
  if (!display) return undefined;
  const match = display.match(/^(\d+):(\d{2})$/);
  if (!match) return undefined;
  return Number(match[1]) * 60 + Number(match[2]);
};

const quarterWeight = (period: number | undefined): number => {
  if (period === undefined) return 1;
  if (period <= 1) return 0.5;
  if (period === 2) return 0.75;
  if (period === 3) return 1;
  return 1.5;
};

export function computeRatingV4(
  gameStats: GameStats,
  rawProbabilities: ProbabilityItem[],
  rawPlays: PlayItem[] = [],
): RatingV4 {
  const periodByPlayId = new Map<string, number>();
  for (const play of rawPlays) {
    const id = itemId(play.id) ?? itemId(play.$ref);
    if (id && typeof play.period?.number === "number") {
      periodByPlayId.set(id, play.period.number);
    }
  }

  const probabilities = rawProbabilities
    .map((item, index) => {
      const playId = itemId(item.playId);
      return {
        probability: item.homeWinPercentage,
        sequence: Number(item.sequenceNumber ?? index),
        period: item.period?.number ??
          (playId ? periodByPlayId.get(playId) : undefined),
        playId,
      };
    })
    .filter((item): item is typeof item & { probability: number } =>
      typeof item.probability === "number" && Number.isFinite(item.probability)
    )
    .sort((a, b) => a.sequence - b.sequence);

  const wpByPlayId = new Map<string, number>();
  for (const item of probabilities) {
    if (item.playId) wpByPlayId.set(item.playId, item.probability);
  }

  const finalPlay = [...rawPlays].reverse().find(
    (play) => typeof play.homeScore === "number" && typeof play.awayScore === "number",
  );
  const finalHome = finiteOrZero(finalPlay?.homeScore);
  const finalAway = finiteOrZero(finalPlay?.awayScore);
  const homeWon = finalHome > finalAway;
  const margin = finiteOrZero(gameStats.scenario?.marginOfVictory) ||
    Math.abs(finalHome - finalAway);

  // --- Drama (50) ---
  let leverageSum = 0;
  for (const item of probabilities) {
    leverageSum += Math.min(item.probability, 1 - item.probability) *
      quarterWeight(item.period);
  }
  const lateLeverage = scale(leverageSum, 10, 55, 28);

  let weightedLeadChangeSum = 0;
  let lastLeader = 0;
  let lastLeadChangeAt: { period: number; secondsLeft?: number } | undefined;
  let finalLeader = 0;
  for (const play of rawPlays) {
    if (typeof play.homeScore !== "number" || typeof play.awayScore !== "number") {
      continue;
    }
    const leader = Math.sign(play.homeScore - play.awayScore);
    finalLeader = leader;
    if (leader === 0) continue;
    if (lastLeader !== 0 && leader !== lastLeader) {
      const period = play.period?.number ?? 0;
      const secondsLeft = clockSecondsLeft(play);
      let weight = 1;
      if (period === 3) weight = 1.25;
      else if (period === 4 && secondsLeft !== undefined && secondsLeft <= 300) weight = 2;
      else if (period >= 4 && secondsLeft !== undefined && secondsLeft <= 120) weight = 3;
      else if (period > 4) weight = 3;
      weightedLeadChangeSum += weight;
      lastLeadChangeAt = { period, secondsLeft };
    }
    lastLeader = leader;
  }
  const weightedLeadChanges = scale(weightedLeadChangeSum, 1, 8, 8);

  const winnerProbabilities = probabilities.map((item) =>
    homeWon ? item.probability : 1 - item.probability
  );
  const minWinnerProbability = winnerProbabilities.length
    ? Math.min(...winnerProbabilities)
    : 0.5;
  const comeback = clamp((0.5 - minWinnerProbability) / 0.45, 0, 1) * 6;

  const closeFinish = margin <= 10 ? (1 - margin / 11) * 5 : 0;

  const hasOvertime = rawPlays.some((play) => (play.period?.number ?? 0) > 4);
  const walkoff =
    lastLeadChangeAt !== undefined &&
    finalLeader !== 0 &&
    ((lastLeadChangeAt.period === 4 &&
      lastLeadChangeAt.secondsLeft !== undefined &&
      lastLeadChangeAt.secondsLeft <= 120) ||
      lastLeadChangeAt.period > 4);
  const walkoffOvertime = (walkoff ? 2 : 0) + (hasOvertime ? 1 : 0);

  const drama = lateLeverage + weightedLeadChanges + comeback + closeFinish +
    walkoffOvertime;

  // --- Tension (20) ---
  const tensionPlays = rawPlays.filter(
    (play) =>
      (play.period?.number ?? 0) >= 2 &&
      typeof play.homeScore === "number" &&
      typeof play.awayScore === "number",
  );
  const oneScoreShare = tensionPlays.length
    ? tensionPlays.filter((play) =>
      Math.abs((play.homeScore ?? 0) - (play.awayScore ?? 0)) <= 8
    ).length / tensionPlays.length
    : 0;
  const winProbCompetitiveShare = probabilities.length
    ? probabilities.filter((item) =>
      item.probability >= 0.15 && item.probability <= 0.85
    ).length / probabilities.length
    : 0;
  const tension = oneScoreShare * 12 + winProbCompetitiveShare * 8;

  // --- Highlights (20), only while the game was competitive ---
  const isCompetitive = (play: PlayItem): boolean => {
    const id = itemId(play.id) ?? itemId(play.$ref);
    const wp = id ? wpByPlayId.get(id) : undefined;
    return wp === undefined || (wp >= 0.15 && wp <= 0.85);
  };

  let competitiveExplosivePlays = 0;
  let competitiveBigPlays = 0;
  let competitiveTurnovers = 0;
  for (const play of rawPlays) {
    if (!isCompetitive(play)) continue;
    const typeId = play.type?.id;
    const abbr = play.type?.abbreviation;
    const yards = finiteOrZero(play.statYardage);
    if (abbr === "REC" && yards >= 40) competitiveExplosivePlays++;
    else if (abbr === "RUSH" && yards >= 20) competitiveExplosivePlays++;
    else if (abbr === "REC" && yards >= 20) competitiveBigPlays++;
    else if (abbr === "RUSH" && yards >= 10) competitiveBigPlays++;

    if (typeId === "26" || typeId === "29") competitiveTurnovers += 1.2;
    else if (typeId === "39" || typeId === "36" || typeId === "34") {
      competitiveTurnovers += 2.5;
    } else if (
      (typeId === "52" && play.scoringPlay) || typeId === "32" ||
      typeId === "38" || typeId === "37"
    ) {
      competitiveTurnovers += 2.5;
    }
  }
  const offense = gameStats.offense;
  const qbDuel = scale(
    Math.min(
      finiteOrZero(offense?.homeQBR),
      finiteOrZero(offense?.awayQBR),
    ),
    50,
    110,
    6,
  );
  const highlights = clamp(competitiveExplosivePlays * 2 + competitiveBigPlays * 0.5, 0, 8) +
    clamp(competitiveTurnovers, 0, 6) + qbDuel;

  // --- Offense (10) ---
  const scoring = scale(finiteOrZero(offense?.totalPoints), 35, 75, 6);
  const yardsPerPlay = scale(finiteOrZero(offense?.totalYardsPerAttempt), 4.5, 7, 4);
  const offenseScore = scoring + yardsPerPlay;

  // A close game with no quality offense is not a great rewatch: scale
  // drama/tension (and partially highlights) by offensive quality, derived
  // from scoring/YPP plus the QB duel. Gate ranges 0.45 (no offense) to 1.
  const offenseQuality = clamp((offenseScore + qbDuel) / 16, 0, 1);
  const offenseQualityGate = 0.45 + 0.55 * offenseQuality;
  const gatedHighlights = highlights * (0.7 + 0.3 * offenseQuality);

  let rating = clamp(
    Math.round((drama + tension) * offenseQualityGate + gatedHighlights + offenseScore),
    1,
    100,
  );

  // Blowout ceiling: decided before the 4th quarter, big final margin.
  // Softened when the loser still played well (their QB rating): losing
  // big to an elite team despite a strong offensive day is more rewatchable
  // than being non-competitive at 40-3 with a poor QB performance.
  const decidedEarly = probabilities.some((item, index) => {
    const winnerWp = homeWon ? item.probability : 1 - item.probability;
    if (winnerWp < 0.95) return false;
    const period = item.period ??
      (index < probabilities.length * 0.75 ? 3 : 4);
    return period < 4;
  });
  const loserQbr = homeWon
    ? finiteOrZero(offense?.awayQBR)
    : finiteOrZero(offense?.homeQBR);
  const loserQualityBonus = decidedEarly && margin >= 21
    ? scale(loserQbr, 60, 120, 15)
    : 0;
  if (decidedEarly && margin >= 21) {
    rating = Math.min(rating, Math.round(40 + loserQualityBonus));
  }

  return {
    rating,
    components: {
      drama,
      tension,
      highlights,
      offense: offenseScore,
      lateLeverage,
      weightedLeadChanges,
      comeback,
      closeFinish,
      walkoffOvertime,
      oneScoreShare,
      winProbCompetitiveShare,
      competitiveExplosivePlays,
      competitiveBigPlays,
      competitiveTurnovers,
      qbDuel,
      scoring,
      yardsPerPlay,
      offenseQualityGate,
      loserQualityBonus,
    },
  };
}
