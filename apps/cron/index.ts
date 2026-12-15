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

async function fetchEspn(url: string): Promise<Response> {
  return fetch(url, { headers: espnHeaders });
}

export default {
  async scheduled(event: ScheduledController, env: Env): Promise<void> {

    const currentEventsResponse = await fetchEspn(SCOREBOARD_URL);
    if (!currentEventsResponse.ok) {
      throw new Error(`ESPN event discovery failed: ${currentEventsResponse.status}`);
    }

    const currentEvents = await currentEventsResponse.json() as EspnScoreboard;
    const year = Number(currentEvents.season?.year);
    const seasonType = Number(currentEvents.season?.type ?? 2);
    const currentWeek = Number(
      currentEvents.week?.number ?? currentEvents.events?.[0]?.week?.number,
    );
    if (!Number.isInteger(year) || !Number.isInteger(currentWeek)) {
      throw new Error("ESPN event discovery did not include a season and week");
    }

    // Discover from week 1, but skip scoreboard fetches for weeks already in
    // D1: saves subrequests on every run once a week has been discovered.
    const existing = await env.DB.prepare(
      "SELECT DISTINCT week FROM game_stats WHERE season = ?",
    ).bind(year).all<{ week: number }>();
    const knownWeeks = new Set(existing.results.map((row) => row.week));
    const firstWeek = 1;
    const weeks = await Promise.all(
      Array.from({ length: currentWeek - firstWeek + 1 }, async (_, index) => {
        const week = firstWeek + index;
        if (week === currentWeek && currentEvents.events?.length) {
          return { week, items: currentEvents.events };
        }
        if (knownWeeks.has(week)) {
          return { week, items: [] };
        }
        const response = await fetchEspn(
          `${SCOREBOARD_URL}?week=${week}&season=${year}&seasontype=${seasonType}`,
        );
        if (response.status === 404) return { week, items: [] };
        if (!response.ok) throw new Error(`ESPN week ${week} lookup failed: ${response.status}`);
        const list = await response.json() as EspnScoreboard;
        // Scoreboard may fall back to the current week for invalid params;
        // only keep events that actually belong to the requested week.
        const items = (list.events ?? []).filter(
          (item) => item.week?.number === undefined || item.week.number === week,
        );
        return { week, items };
      }),
    );

    const candidates = weeks.flatMap(({ week, items }) => items.flatMap((item) => {
      const id = item.id ? String(item.id) : undefined;
      return id ? [{ id, week }] : [];
    }));

    if (candidates.length) {
      const insertPending = env.DB.prepare(
        "INSERT INTO game_stats (event_id, season, week, status) VALUES (?, ?, ?, 'pending') ON CONFLICT(event_id) DO NOTHING",
      );
      await env.DB.batch(candidates.map(({ id, week }) => insertPending.bind(id, year, week)));
    }

    const pending = await env.DB.prepare(
      "SELECT event_id, season, week FROM game_stats WHERE status = 'pending' ORDER BY season, week",
    ).all<{ event_id: string; season: number; week: number }>();
    console.log("pending count", pending.results?.length || 0);
    const pendingByWeek = new Map<string, { season: number; week: number; ids: Set<string> }>();
    for (const row of pending.results) {
      const key = `${row.season}:${row.week}`;
      const group = pendingByWeek.get(key) ?? {
        season: row.season,
        week: row.week,
        ids: new Set<string>(),
      };
      group.ids.add(row.event_id);
      pendingByWeek.set(key, group);
    }

    const upsert = env.DB.prepare(
      "INSERT INTO game_stats (event_id, season, week, status, payload, updated_at) VALUES (?, ?, ?, 'complete', ?, CURRENT_TIMESTAMP) ON CONFLICT(event_id) DO UPDATE SET season = excluded.season, week = excluded.week, status = 'complete', payload = excluded.payload, updated_at = CURRENT_TIMESTAMP",
    );
    let completedCount = 0;
    for (const group of pendingByWeek.values()) {
      let weekResults: GameStats[];
      try {
        weekResults = await fetchAndComputeWeek(
          String(group.season),
          String(group.week),
          false,
          group.ids,
        );
      } catch (error) {
        // Keep earlier weeks' progress; failed games stay pending for next run.
        console.log(`Week ${group.season}:${group.week} failed: ${error instanceof Error ? error.message : String(error)}`);
        continue;
      }
      if (weekResults.length) {
        await env.DB.batch(weekResults.map((game) => upsert.bind(
          game.id,
          game.year,
          game.week,
          JSON.stringify(game),
        )));
        completedCount += weekResults.length;
      }
    }

    console.log(`Analyzed ${completedCount} games; ${pending.results.length - completedCount} remain pending`);
  },
};

interface EspnScoreboard {
  season?: { year?: number; type?: number };
  week?: { number?: number };
  events?: { id?: string | number; week?: { number?: number } }[];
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

async function fetchAndComputeWeek(
  year: string,
  week: string,
  debug: boolean,
  onlyIds: Set<string>,
): Promise<GameStats[]> {
  const results: (GameStats | null)[] = [];
  // Sequential on purpose: gentler on ESPN rate limits than firing a whole
  // week's summaries concurrently.
  for (const id of onlyIds) {
    {
      let resSummary = await fetchEspn(`${SUMMARY_URL}?event=${id}`);
      for (let attempt = 1; attempt <= 3 && !resSummary.ok && resSummary.status !== 404; attempt++) {
        await new Promise((resolve) => setTimeout(resolve, 500 * attempt));
        resSummary = await fetchEspn(`${SUMMARY_URL}?event=${id}`);
      }
      if (resSummary.status === 404) continue;
      if (!resSummary.ok) {
        throw new Error(`ESPN summary failed for ${id}: ${resSummary.status}`);
      }
      const summary = await resSummary.json() as EspnSummary;
      const competition = summary.header?.competitions?.[0];
      // Not played yet (or no play-by-play yet): leave it pending for a later run.
      if (!competition?.status?.type?.completed) continue;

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
      if (!plays.length) continue;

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
      
      if (plays.length) {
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
          year: Number(year),
          week: Number(week),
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
        
        const { computeRatingV2 } = await import("./ratings-v2.ts");
        const { computeRatingV3 } = await import("./ratings-v3.ts");
        const { computeRatingV4 } = await import("./ratings-v4.ts");

        gameStats.ratingsV2 = {
          version: 2,
          ...computeRatingV2(v2GameStats, winprobability, plays),
        };
        gameStats.ratingsV3 = {
          version: 3,
          ...computeRatingV3(v2GameStats, winprobability, plays),
        };
        gameStats.ratingsV4 = {
          version: 4,
          ...computeRatingV4(v2GameStats, winprobability, plays),
        };
        
        if (debug) console.log(JSON.stringify(gameStats));
        results.push(gameStats);
      }
    }
  }

  return results.filter(Boolean) as GameStats[];
}

