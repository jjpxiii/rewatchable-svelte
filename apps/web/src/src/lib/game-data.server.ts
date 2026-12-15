import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { GameStats } from '../../../../shared/types.ts';
import { computeDefensiveBigPlays, computeOffensiveRating } from '../rating';
import { getFakeGameStats } from '#lib/fake-game-stats';

interface StoredGame extends GameStats {
	ratingsV3?: { rating?: number };
	ratingsV4?: { rating?: number };
}

const snapshotPath = resolve(process.cwd(), '.generated/games.json');
let cachedGames: GameStats[] | undefined;

function normalizeGame(game: StoredGame): GameStats {
	const offensiveRating = game.offensiveRating ?? computeOffensiveRating(game);
	const defensiveBigPlays = game.defensiveBigPlays ?? computeDefensiveBigPlays(game);
	const scenarioRating = game.scenarioRating ?? game.scenario?.scenarioRating ?? 0;
	const totalRating =
		game.totalRating ?? offensiveRating * 1.5 + defensiveBigPlays * 0.5 + scenarioRating;

	return { ...game, offensiveRating, defensiveBigPlays, scenarioRating, totalRating };
}

export function getAllGames(): GameStats[] {
	if (cachedGames) return cachedGames;
	const useFake = process.env.USE_FAKE_DATA === '1';
	if (!useFake && existsSync(snapshotPath)) {
		const value: unknown = JSON.parse(readFileSync(snapshotPath, 'utf8'));
		if (!Array.isArray(value)) throw new Error('The D1 game snapshot must contain an array.');
		cachedGames = (value as StoredGame[]).map(normalizeGame);
		return cachedGames;
	}

	// Production builds must never silently fall back to fake sample data:
	// any builder without the snapshot (e.g. a parallel git-triggered build)
	// should fail instead of deploying wrong content over the real site.
	if (
		!useFake &&
		(process.env.REQUIRE_D1_SNAPSHOT === '1' || process.env.NODE_ENV === 'production')
	) {
		throw new Error('The D1 game snapshot is missing; run the snapshot script before building.');
	}
	cachedGames = getFakeGameStats().map(normalizeGame);
	return cachedGames;
}

export function getAvailableYears(): number[] {
	return [...new Set(getAllGames().map((game) => game.year))].sort((a, b) => b - a);
}

export function getLastWeek(games: GameStats[]): number {
	return games.reduce((maximum, game) => Math.max(maximum, game.week ?? 0), 0);
}
