import type { GameStats } from '../../../../shared/types';

export interface Pillar {
	value: number | undefined;
	max: number;
}

export interface V4Pillars {
	drama: Pillar;
	tension: Pillar;
	highlights: Pillar;
	offense: Pillar;
}

type V4Components = {
	drama?: number;
	tension?: number;
	highlights?: number;
	offense?: number;
	offenseQualityGate?: number;
};

/**
 * Effective (post-gate) pillar contributions: drama/tension were scaled by
 * offenseQualityGate and highlights by (0.7 + 0.3 * quality) when the overall
 * rating was computed, so displaying these makes the pillars sum to the rating.
 * Ring fill (value/max) still equals the raw pillar proportion because max is
 * scaled by the same factor. Legacy payloads use the raw pillar values.
 */
export function effectivePillars(components: V4Components | undefined): V4Pillars | undefined {
	const gate = components?.offenseQualityGate;
	if (!components) return undefined;
	if (gate === undefined) {
		return {
			drama: { value: components.drama, max: 50 },
			tension: { value: components.tension, max: 20 },
			highlights: { value: components.highlights, max: 20 },
			offense: { value: components.offense, max: 10 }
		};
	}
	const quality = Math.min(1, Math.max(0, (gate - 0.45) / 0.55));
	const highlightsMult = 0.7 + 0.3 * quality;
	return {
		drama: { value: (components.drama ?? 0) * gate, max: 50 * gate },
		tension: { value: (components.tension ?? 0) * gate, max: 20 * gate },
		highlights: { value: (components.highlights ?? 0) * highlightsMult, max: 20 * highlightsMult },
		offense: { value: components.offense ?? 0, max: 10 }
	};
}

export type GameSort = 'v4' | keyof V4Pillars;

export function sortGamesByV4(games: GameStats[], order: GameSort): GameStats[] {
	return games
		.map((game) => {
			const rating = game.ratingsV4?.rating ?? -1;
			const components = game.ratingsV4?.components;
			if (order === 'v4') {
				return { game, primary: rating, secondary: components?.highlights ?? -1 };
			}
			const contribution = effectivePillars(components)?.[order].value ?? -1;
			return { game, primary: contribution, secondary: rating };
		})
		.sort((a, b) => b.primary - a.primary || b.secondary - a.secondary)
		.map(({ game }) => game);
}
