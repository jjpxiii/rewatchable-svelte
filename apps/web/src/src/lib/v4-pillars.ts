export interface Pillar {
	value: number;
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
 * scaled by the same factor. Returns undefined for legacy payloads without a gate.
 */
export function effectivePillars(components: V4Components | undefined): V4Pillars | undefined {
	const gate = components?.offenseQualityGate;
	if (!components || gate === undefined) return undefined;
	const quality = Math.min(1, Math.max(0, (gate - 0.45) / 0.55));
	const highlightsMult = 0.7 + 0.3 * quality;
	return {
		drama: { value: (components.drama ?? 0) * gate, max: 50 * gate },
		tension: { value: (components.tension ?? 0) * gate, max: 20 * gate },
		highlights: { value: (components.highlights ?? 0) * highlightsMult, max: 20 * highlightsMult },
		offense: { value: components.offense ?? 0, max: 10 }
	};
}
