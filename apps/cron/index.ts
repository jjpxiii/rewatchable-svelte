import type { GameStats } from "../shared/types.ts";
import computeScenarioRating from "./ratings.ts";

interface Env {
  DB: D1Database;
}

const SCOREBOARD_URL =
  "https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard";
const SUMMARY_URL =
  "https://site.api.espn.com/apis/site/v2/sports/football/nfl/summary";

const espnHeaders = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  "Accept": "application/json",
  "x-espn-fantasy-football-ver": "null",
};

const PRESEASON = 1;
const REGULAR_SEASON = 2;
const POSTSEASON = 3;
const REGULAR_SEASON_WEEKS = 18;
const MAX_POSTSEASON_WEEK = 6;
const MAX_PENDING_PER_RUN = 20;

async function fetchEspn(url: string): Promise<Response> {
  return fetch(url, { headers: espnHeaders, signal: AbortSignal.timeout(10_000) });
}

async function discoverGames(failures: unknown[]) {
  const response = await fetchEspn(SCOREBOARD_URL);
  if (!response.ok) throw new Error(`ESPN event discovery failed: ${response.status}`);

  const current = await response.json() as EspnScoreboard;
  const year = current.season?.year;
  const seasonType = current.season?.type ?? REGULAR_SEASON;
  const currentWeek = current.week?.number ?? current.events?.[0]?.week?.number;
  const maxWeek = seasonType === POSTSEASON ? MAX_POSTSEASON_WEEK : REGULAR_SEASON_WEEKS;
  if (!year || !Number.isInteger(year) || currentWeek === undefined ||
      !Number.isInteger(currentWeek) || currentWeek < 0 || currentWeek > maxWeek) {
    throw new Error("ESPN event discovery did not include a valid season and week");
  }

  // Reconcile past weeks too: a successful scoreboard can contain only part of a week.
  const phases = seasonType === POSTSEASON
    ? [{ type: REGULAR_SEASON, lastWeek: REGULAR_SEASON_WEEKS }, { type: seasonType, lastWeek: currentWeek }]
    : [{ type: seasonType, lastWeek: currentWeek }];

  const candidates = new Map<string, number>();
  for (const { type, lastWeek } of phases) {
    const firstWeek = type === PRESEASON ? 0 : 1;
    for (let week = firstWeek; week <= lastWeek; week++) {
      try {
        let board = current;
        if (type !== seasonType || week !== currentWeek || !current.events?.length) {
          const params = new URLSearchParams({ dates: String(year), seasontype: String(type), week: String(week) });
          const weeklyResponse = await fetchEspn(`${SCOREBOARD_URL}?${params}`);
          if (weeklyResponse.status === 404) continue;
          if (!weeklyResponse.ok) throw new Error(`HTTP ${weeklyResponse.status}`);
          board = await weeklyResponse.json() as EspnScoreboard;
        }

        for (const item of board.events ?? []) {
          const eventYear = item.season?.year ?? board.season?.year;
          const eventType = item.season?.type ?? board.season?.type;
          const eventWeek = item.week?.number ?? board.week?.number;
          if (item.id && eventYear === year && eventType === type && eventWeek === week) {
            candidates.set(String(item.id), week);
          }
        }
      } catch (error) {
        failures.push(new Error(`ESPN discovery failed for ${year} season type ${type} week ${week}`, { cause: error }));
      }
    }
  }
  return { year, candidates };
}

export default {
  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    const failures: unknown[] = [];
    const discovered = await discoverGames(failures).catch((error: unknown) => {
      failures.push(error);
    });
    if (discovered?.candidates.size) {
      const insertPending = env.DB.prepare(
        "INSERT INTO game_stats (event_id, season, week, status) VALUES (?, ?, ?, 'pending') ON CONFLICT(event_id) DO NOTHING",
      );
      await env.DB.batch(Array.from(discovered.candidates, ([id, week]) =>
        insertPending.bind(id, discovered.year, week)
      ));
    }

    // Work through the queue in bounded runs, rotating unavailable games to the back.
    const pending = await env.DB.prepare(
      "SELECT event_id, season, week FROM game_stats WHERE status = 'pending' ORDER BY updated_at, season, week, event_id LIMIT ?",
    ).bind(MAX_PENDING_PER_RUN).all<{ event_id: string; season: number; week: number }>();
    const complete = env.DB.prepare(
      "UPDATE game_stats SET status = 'complete', payload = ?, updated_at = CURRENT_TIMESTAMP WHERE event_id = ? AND status = 'pending'",
    );
    const defer = env.DB.prepare(
      "UPDATE game_stats SET updated_at = CURRENT_TIMESTAMP WHERE event_id = ? AND status = 'pending'",
    );

    const updates: D1PreparedStatement[] = [];
    let completed = 0;
    for (const { event_id: id, season, week } of pending.results) {
      try {
        const game = await fetchAndComputeGame(id, season, week);
        if (game) {
          updates.push(complete.bind(JSON.stringify(game), id));
          completed++;
          continue;
        }
      } catch (error) {
        failures.push(new Error(`ESPN summary failed for ${id}`, { cause: error }));
      }
      updates.push(defer.bind(id));
    }
    if (updates.length) await env.DB.batch(updates);

    console.log("Game sync", { attempted: pending.results.length, completed, errors: failures.length });
    if (failures.length) {
      for (const error of failures) console.error(error);
      throw new AggregateError(failures, `Game sync encountered ${failures.length} errors`);
    }
  },
};

interface EspnScoreboard {
  season?: { year?: number; type?: number };
  week?: { number?: number };
  events?: {
    id?: string | number;
    season?: { year?: number; type?: number };
    week?: { number?: number };
  }[];
}

interface EspnPlay {
  id?: string;
  sequenceNumber?: string;
  clock?: { displayValue?: string };
  text: string;
  period: { number: number };
  statYardage: number;
  type: { abbreviation: string; id: string; text: string };
  awayScore: number;
  homeScore: number;
  start: { down: number; yardsToEndzone: number };
  scoringPlay: unknown;
}

interface EspnSummary {
  header?: {
    competitions?: {
      status?: { type?: { completed?: boolean } };
      competitors?: {
        homeAway?: string;
        team?: { id?: string; displayName?: string; abbreviation?: string };
      }[];
    }[];
  };
  drives?: {
    previous?: { plays?: EspnPlay[] }[];
    current?: { plays?: EspnPlay[] };
  };
  winprobability?: { homeWinPercentage: number; playId?: string }[];
  boxscore?: {
    players?: {
      team?: { id?: string };
      statistics?: {
        name?: string;
        keys?: string[];
        athletes?: { stats?: string[] }[];
      }[];
    }[];
  };
}

function teamQBR(summary: EspnSummary, teamId: string | undefined): number {
  const teamStats = summary.boxscore?.players?.find(
    (player) => player.team?.id === teamId,
  );
  const passing = teamStats?.statistics?.find((stat) => stat.name === "passing");
  // The old core leaders "quarterbackRating" value matches the summary's
  // QBRating (passer rating) column, not adjQBR.
  const ratingIndex = passing?.keys?.indexOf("QBRating") ?? -1;
  const qbrIndex = ratingIndex >= 0
    ? ratingIndex
    : passing?.keys?.indexOf("adjQBR") ?? -1;
  if (!passing || qbrIndex < 0) return 0;
  const values = (passing.athletes ?? []).flatMap((athlete) => {
    const value = Number.parseFloat(athlete.stats?.[qbrIndex] ?? "");
    return Number.isFinite(value) ? [value] : [];
  });
  return values.length ? Math.max(...values) : 0;
}

async function fetchAndComputeGame(id: string, year: number, week: number): Promise<GameStats | undefined> {
  const params = new URLSearchParams({ event: id });
  const resSummary = await fetchEspn(`${SUMMARY_URL}?${params}`);
  if (resSummary.status === 404) return;
  if (!resSummary.ok) throw new Error(`HTTP ${resSummary.status}`);
  const summary = await resSummary.json() as EspnSummary;
  const competition = summary.header?.competitions?.[0];
  // Not played yet (or no play-by-play yet): leave it pending for a later run.
  if (!competition?.status?.type?.completed) return;

  const competitors = competition.competitors ?? [];
  const home = competitors.find((item) => item.homeAway === "home");
  const away = competitors.find((item) => item.homeAway === "away");
  const fullName = `${away?.team?.displayName ?? ""} at ${home?.team?.displayName ?? ""}`;
  const shortName = `${away?.team?.abbreviation ?? ""} @ ${home?.team?.abbreviation ?? ""}`;
  const homeQBR = teamQBR(summary, home?.team?.id);
  const awayQBR = teamQBR(summary, away?.team?.id);

  const winprobability = summary.winprobability ?? [];
  if (!winprobability.length) {
    console.log(`No probability data for ${id}; using defaults`);
  }
  const { scenarioData, scenarioRating } = winprobability.length
    ? computeScenarioRating({ items: winprobability })
    : { scenarioData: {}, scenarioRating: 0 };

  const drives = [
    ...(summary.drives?.previous ?? []),
    ...(summary.drives?.current ? [summary.drives.current] : []),
  ];
  const plays = drives.flatMap((drive) => drive.plays ?? []);
  if (!plays.length) return;

  let offensiveBigPlays = 0;
  let offensiveExplosivePlays = 0;
  let leadershipChange = 0;
  let fourthQuarterLeadershipChange = 0;
  let awayScore = 0;
  let homeScore = 0;
  let isHomeLead = false;
  let sacks = 0;
  let punts = 0;
  let interceptions = 0;
  let defensiveTds = 0;
  let fumbleRecs = 0;
  let blockedKicks = 0;
  let safeties = 0;
  let specialTeamsTd = 0;
  let goalLineStands = 0;
  let totalPlays = 0;
  let totalYards = 0;
  let totalPoints = 0;
  let totalYardsPerAttempt = 0.0;
  let totalPassPlays = 0;
  let totalRushPlays = 0;
  let totalRushYards = 0;
  let totalPassYards = 0;
  const overtimeOffense = {
    offensiveBigPlays: 0,
    offensiveExplosivePlays: 0,
    totalPlays: 0,
    totalYards: 0,
  };
  const overtimeDefense = {
    defensiveTds: 0,
    fumbleRecs: 0,
    specialTeamsTd: 0,
    interceptions: 0,
    blockedKicks: 0,
    safeties: 0,
    goalLineStands: 0,
  };

  plays.map(
    (i: EspnPlay) => {
      try {
        if (i?.text?.endsWith("No Play.")) {
          return;
        }
        if (i?.period?.number > 4) {
          if (
            ["3", "5", "7", "24", "67", "68"].includes(i?.type?.id) &&
            i?.text?.indexOf("PENALTY") < 0
          ) {
            overtimeOffense.totalPlays++;
            overtimeOffense.totalYards += i.statYardage ?? 0;
          }
          if (i.type?.abbreviation === "REC") {
            if (i.statYardage >= 40) {
              overtimeOffense.offensiveExplosivePlays++;
            } else if (i.statYardage >= 20) {
              overtimeOffense.offensiveBigPlays++;
            }
          }
          if (i.type?.abbreviation === "RUSH") {
            if (i.statYardage >= 20) {
              overtimeOffense.offensiveExplosivePlays++;
            } else if (i.statYardage >= 10) {
              overtimeOffense.offensiveBigPlays++;
            }
          }
          if (["39", "36", "34"].includes(i?.type?.id)) {
            overtimeDefense.defensiveTds++;
          }
          if (i?.type?.id === "29") overtimeDefense.fumbleRecs++;
          if (i?.type?.id === "52" && i.scoringPlay) {
            overtimeDefense.specialTeamsTd++;
          }
          if (i?.type?.id === "26") overtimeDefense.interceptions++;
          if (["17", "18"].includes(i?.type?.id)) {
            overtimeDefense.blockedKicks++;
          }
          if (i?.type?.id === "20") overtimeDefense.safeties++;
          if (["32", "38", "37"].includes(i?.type?.id)) {
            overtimeDefense.specialTeamsTd++;
          }
          if (
            i?.start?.down === 4 &&
            i?.start?.yardsToEndzone <= 5 &&
            !["52", "66", "59", "21", "75", "8", "2"].includes(
              i?.type?.id,
            ) &&
            !i?.scoringPlay
          ) {
            overtimeDefense.goalLineStands++;
          }
          return;
        }
        // total plays and yards
        if (
          i?.type?.id === "3" ||
          i?.type?.id === "5" ||
          i?.type?.id === "7" ||
          i?.type?.id === "24" ||
          i?.type?.id === "67" ||
          i?.type?.id === "68"
        ) {
          if (i?.text?.indexOf("PENALTY") < 0) {
            totalPlays++;
            totalYards += i.statYardage;
          }
        }
        // big plays
        if (i.type?.abbreviation === "REC") {
          totalPassPlays++;
          totalPassYards += i.statYardage;
          if (i.statYardage >= 40) {
            offensiveExplosivePlays++;
          } else if (i.statYardage >= 20) {
            offensiveBigPlays++;
          }
        }
        if (i.type?.abbreviation === "RUSH") {
          totalRushPlays++;
          totalRushYards += i.statYardage;
          if (i.statYardage >= 20) {
            offensiveExplosivePlays++;
          } else if (i.statYardage >= 10) {
            offensiveBigPlays++;
          }
        }

        //   scoring
        if (
          (i.awayScore !== awayScore || i.homeScore !== homeScore) &&
          ((Math.sign(i.awayScore - i.homeScore) !==
              Math.sign(awayScore - homeScore) &&
            Math.sign(i.awayScore - i.homeScore) !== 0) ||
            (Math.sign(awayScore - homeScore) === 0 &&
              Math.sign(i.awayScore - i.homeScore) !==
                Number(isHomeLead)))
        ) {
          if (i?.period?.number === 4) {
            fourthQuarterLeadershipChange++;
          }

          isHomeLead = !isHomeLead;
          leadershipChange++;
          awayScore = i.awayScore;
          homeScore = i.homeScore;
        }

        // defensive rating
        if (i.type?.id === "7") {
          sacks++;
        }
        if (i?.type?.id === "52") {
          punts++;
        }
        if (i?.type?.id === "52" && i.scoringPlay) {
          specialTeamsTd++;
        }
        if (i?.type?.id === "26") {
          interceptions++;
        }

        if (
          i?.type?.id === "39" ||
          i?.type?.id === "36" ||
          i?.type?.id === "34"
        ) {
          defensiveTds++;
        }

        if (i?.type?.id === "29") {
          fumbleRecs++;
        }

        if (i?.type?.id === "17" || i?.type?.id === "18") {
          blockedKicks++;
        }

        if (i?.type?.id === "20") {
          safeties++;
        }
        if (i?.type?.id === "32") {
          specialTeamsTd++;
        }
        if (i?.type?.id === "38") {
          specialTeamsTd++;
        }
        if (i?.type?.id === "37") {
          specialTeamsTd++;
        }

        if (
          i?.start?.down === 4 &&
          i?.start?.yardsToEndzone <= 5 &&
          !["52", "66", "59", "21", "75", "8", "2"].includes(
            i?.type?.id,
          ) &&
          !i?.scoringPlay
        ) {
          goalLineStands++;
        }
      } catch (e) {
        console.log(id);
        console.log(e);
      }
    },
  );

  totalPoints = Number(
    plays[plays.length - 1]?.awayScore +
      plays[plays.length - 1]?.homeScore,
  );

  const marginOfVictory = Math.abs(
    plays[plays.length - 1]?.awayScore -
      plays[plays.length - 1]?.homeScore,
  );

  let finalScenarioRating = scenarioRating;
  finalScenarioRating += marginOfVictory <= 3
    ? 2
    : marginOfVictory <= 8
    ? 1
    : 0;

  totalYardsPerAttempt = Math.round((totalYards / totalPlays) * 100) / 100;

  const totalPassYardsPerAttempt =
    Math.round((totalPassYards / totalPassPlays) * 100) / 100;
  const totalRushYardsPerAttempt =
    Math.round((totalRushYards / totalRushPlays) * 100) / 100;

  finalScenarioRating += fourthQuarterLeadershipChange;

  const gameStats = {
    id,
    year,
    week,
    fullName,
    shortName,
    scenario: {
      marginOfVictory,
      fourthQuarterLeadershipChange,
      leadershipChange,
      scenarioRating: finalScenarioRating,
      scenarioData,
    },
    offense: {
      offensiveBigPlays,
      offensiveExplosivePlays,
      totalPlays,
      totalPoints,
      totalYards,
      totalYardsPerAttempt,
      totalPassYards,
      totalPassYardsPerAttempt,
      totalRushYards,
      totalRushYardsPerAttempt,
      homeQBR,
      awayQBR,
    },
    defense: {
      punts,
      sacks,
      interceptions,
      defensiveTds,
      fumbleRecs,
      blockedKicks,
      safeties,
      specialTeamsTd,
      goalLineStands,
    },
  } as GameStats;

  const v2GameStats: GameStats = {
    ...gameStats,
    offense: {
      ...gameStats.offense,
      offensiveBigPlays: gameStats.offense.offensiveBigPlays +
        overtimeOffense.offensiveBigPlays,
      offensiveExplosivePlays: gameStats.offense.offensiveExplosivePlays +
        overtimeOffense.offensiveExplosivePlays,
      totalPlays: gameStats.offense.totalPlays +
        overtimeOffense.totalPlays,
      totalYards: gameStats.offense.totalYards +
        overtimeOffense.totalYards,
      totalYardsPerAttempt:
        (gameStats.offense.totalYards + overtimeOffense.totalYards) /
          (gameStats.offense.totalPlays + overtimeOffense.totalPlays) ||
        0,
    },
    defense: {
      ...gameStats.defense,
      ...Object.fromEntries(
        Object.entries(overtimeDefense).map(([key, value]) => [
          key,
          gameStats.defense[key as keyof typeof overtimeDefense] + value,
        ]),
      ),
    },
  };

  const { computeRatingV3 } = await import("./ratings-v3.ts");
  const { computeRatingV4 } = await import("./ratings-v4.ts");

  gameStats.ratingsV3 = {
    version: 3,
    ...computeRatingV3(v2GameStats, winprobability, plays),
  };
  gameStats.ratingsV4 = {
    version: 4,
    ...computeRatingV4(v2GameStats, winprobability, plays),
  };

  return gameStats;
}
