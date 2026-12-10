export interface RatingInfo {
	title: string;
	summary: string;
	lines: string[];
}

export const legacyOffensiveInfo: RatingInfo = {
	title: 'Offensive Rating',
	summary: 'Sum of threshold bonuses for explosive offense (max ~12):',
	lines: [
		'Explosive-play rate (40+ yd gains / plays) above 3%: +1',
		'Big-play rate (20+ yd gains / plays) above 10%: +1',
		'Total points: > 50 +1, > 60 +2, > 75 +3',
		'Total yards: > 800 +1, > 1000 +2',
		'Yards per play: ≥ 5 +1, ≥ 6 +3',
		'Each QB passer rating: > 100 +0.5, > 120 +1 (max +2)'
	]
};

export const legacyDefensiveInfo: RatingInfo = {
	title: 'Defensive Big Plays',
	summary: 'Weighted count of disruptive defensive plays:',
	lines: [
		'Defensive touchdown: ×3',
		'Special-teams touchdown: ×3',
		'Interception: ×1',
		'Fumble recovery: ×1',
		'Blocked kick: ×1',
		'Safety: ×1',
		'Goal-line stand (4th down inside the 5, no score): ×1'
	]
};

export const legacyScenarioInfo: RatingInfo = {
	title: 'Scenario Rating',
	summary: 'How dramatic the win-probability swings were:',
	lines: [
		'Win-probability swing (max − min home WP): > 0.70 +1, > 0.90 +2, > 0.95 +3',
		'Home team ahead 40–60% of the game: +1',
		'Home team ahead 40–60% in the final quarter: +1',
		'Close finish: margin ≤ 3 +2, ≤ 8 +1',
		'+1 per 4th-quarter lead change'
	]
};

export const legacyTotalInfo: RatingInfo = {
	title: 'Total Rating',
	summary: 'Offensive Rating × 1.5 + Defensive Big Plays × 0.5 + Scenario Rating × 1',
	lines: ['Offense is weighted the most, defense half, scenario full']
};

export const ratingV2TotalInfo: RatingInfo = {
	title: 'Rating v2 (1–100)',
	summary:
		'raw = Offense × 1.5 + Defense × 0.5 + Scenario, then normalized to 1–100 via 1 + 99 × (1 − e^(−raw / 8.7)), so typical totals land mid-scale and blowouts saturate near 100.',
	lines: [
		'Offense (max ~12) is weighted ×1.5',
		'Defense (unbounded) is weighted ×0.5',
		'Scenario (max 10) is weighted ×1'
	]
};

export const ratingV2OffensiveInfo: RatingInfo = {
	title: 'v2 Offense Score',
	summary: 'Same threshold bonuses as the legacy offensive rating (max ~12):',
	lines: [
		'Explosive-play rate ≥ 3%: +1',
		'Big-play rate ≥ 10%: +1',
		'Total points: > 50 +1, > 60 +2, > 75 +3',
		'Total yards: > 800 +1, > 1000 +2',
		'Yards per play: ≥ 5 +1, ≥ 6 +3',
		'Each QB passer rating: > 100 +0.5, > 120 +1 (max +2)'
	]
};

export const ratingV2DefensiveInfo: RatingInfo = {
	title: 'v2 Defense Score',
	summary: 'Weighted count of disruptive defensive plays (unbounded):',
	lines: [
		'Defensive touchdown: ×3',
		'Special-teams touchdown: ×3',
		'Interception, fumble recovery, blocked kick, safety, goal-line stand: ×1 each'
	]
};

export const ratingV2ScenarioInfo: RatingInfo = {
	title: 'v2 Scenario Score (max 10)',
	summary:
		'min(10, win-probability volatility × 1.5 + min(2, late volatility × 2) + late close share)',
	lines: [
		'Volatility = sum of |Δ home win %| over every play',
		'Late volatility counts only 4th-quarter-and-later movement',
		'Late close share = share of late plays with home WP between 10% and 90%'
	]
};

export const ratingV3TotalInfo: RatingInfo = {
	title: 'Rating v3 (1–100)',
	summary:
		'1 + Offense (max 35) + Defense (max 20) + Scenario (max 44), clamped to 1–100.',
	lines: [
		'Scenario drama is the biggest driver in v3',
		'Every component is linearly scaled between a floor and ceiling'
	]
};

export const ratingV3OffenseInfo: RatingInfo = {
	title: 'v3 Offense (max 35)',
	summary: 'Linear scales between a floor and a ceiling:',
	lines: [
		'Scoring: points 20 → 75, worth up to 12',
		'Yards per play: 3.5 → 8.5, worth up to 7',
		'Explosive-play rate: 1% → 8%, worth up to 7',
		'Big-play rate: 4% → 18%, worth up to 4',
		'QB play: each passer rating 75 → 125, worth up to 2.5 (max 5)'
	]
};

export const ratingV3DefenseInfo: RatingInfo = {
	title: 'v3 Defense (max 20)',
	summary: 'Linear scales between a floor and a ceiling:',
	lines: [
		'Sacks: 1 → 10, worth up to 3',
		'Turnovers (INT + fumble recoveries): 1 → 6, worth up to 7',
		'Defensive impact up to 10: def./ST touchdowns ×3, blocked kicks & safeties ×2, goal-line stands ×1'
	]
};

export const ratingV3ScenarioInfo: RatingInfo = {
	title: 'v3 Scenario (max 44)',
	summary: 'Drama metrics, each linearly scaled to its cap:',
	lines: [
		'Win-probability volatility 0.3 → 3.5: up to 14',
		'Late (4Q+) volatility 0.1 → 1.5: up to 10',
		'Late closeness (share of late plays with WP 15–85%): up to 5',
		'Lead changes 1 → 5: up to 5; late lead changes 1 → 3: up to 5',
		'Close finish: margin ≤ 3 +3, ≤ 7 +2, ≤ 10 +1',
		'Overtime game: +2'
	]
};
