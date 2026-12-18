import type { GameStats } from '../../../../shared/types';

function summarize(values: number[]) {
	const total = values.reduce((sum, value) => sum + value, 0);
	return {
		min: Math.round(Math.min(...values)),
		max: Math.round(Math.max(...values)),
		mean: Math.round(total / values.length)
	};
}

export function summarizeGameRatings(games: GameStats[]) {
	if (!games.length) return undefined;

	return {
		total: summarize(games.map((game) => game.totalRating)),
		offensive: summarize(games.map((game) => game.offensiveRating)),
		defensive: summarize(games.map((game) => game.defensiveBigPlays)),
		scenario: summarize(games.map((game) => game.scenarioRating))
	};
}
