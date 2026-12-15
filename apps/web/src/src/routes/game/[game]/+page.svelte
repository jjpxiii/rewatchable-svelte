<script lang="ts">
	import { computeDefensiveBigPlays, computeOffensiveRating } from '../../../rating';
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();
	const v3 = $derived(data.gameStats.ratingsV3);
	const v4 = $derived(data.gameStats.ratingsV4);
	const fmt = (value: number | undefined) =>
		typeof value === 'number' ? String(Math.round(value)) : '—';
</script>

<h1 class="text-lg text-gray-800 font-medium relative">
	{data.gameStats.fullName}
</h1>
<!-- <div
	class={`w-full bg-white rounded-xl overflow-hidden border-2 border-gray-200 transition-all duration-500 relative`}
> -->
<h3>Offense</h3>
YPA {data.gameStats.offense.totalYardsPerAttempt}
<br />
Pass YPA {data.gameStats.offense.totalPassYardsPerAttempt}
<br />
total points {data.gameStats.offense.totalPoints}
<br />
Explosive Plays {data.gameStats.offense.offensiveExplosivePlays}
<br />
Big Plays {data.gameStats.offense.offensiveBigPlays}
<br />
Total Yards {data.gameStats.offense.totalYards}
<br />
Explosive Play rate
{(
	(data.gameStats.offense.offensiveExplosivePlays / data.gameStats.offense.totalPlays) *
	100
).toFixed(2)}
<br />
Big Play rate
{((data.gameStats.offense.offensiveBigPlays / data.gameStats.offense.totalPlays) * 100).toFixed(2)}
<br />
Offensive Rating {Math.round(computeOffensiveRating(data.gameStats))}
<br />
<br />
<h3>Defense</h3>
Defensive Big Plays {Math.round(computeDefensiveBigPlays(data.gameStats))}
<br />
<br />
<h3>Scenario</h3>
Home QB Rating {Math.round(data.gameStats?.offense?.homeQBR ?? 0)}
<br /> Away QB Rating {Math.round(data.gameStats?.offense?.awayQBR ?? 0)}
<br />
margin of victory {data.gameStats.scenario.marginOfVictory}
<br />
leadershipChange {data.gameStats.scenario.leadershipChange}
<br />
4th quarter {data.gameStats.scenario.fourthQuarterLeadershipChange}
<br />
Scenario Rating {Math.round(data.gameStats.scenario.scenarioRating)}
<br />
Total Rating {Math.round(
	computeOffensiveRating(data.gameStats) * 1.5 +
		computeDefensiveBigPlays(data.gameStats) * 0.5 +
		data.gameStats.scenario.scenarioRating
)}
<br />
<br />
<h3>Rating v3</h3>
{#if v3}
	Rating (v3, 1–100): {Math.round(v3.rating)}
	<br />
	Offense (max 35): {fmt(v3.components?.offense)}
	<br />
	Defense (max 20): {fmt(v3.components?.defense)}
	<br />
	Scenario (max 44): {fmt(v3.components?.scenario)}
{:else}
	Rating v3 not available for this game.
{/if}
<br />
<br />
<h3>Rating v4 🧪</h3>
{#if v4}
	Rating (v4, 1–100): {Math.round(v4.rating)}
	<br />
	Drama (max 50): {fmt(v4.components?.drama)}
	<br />
	Tension (max 20): {fmt(v4.components?.tension)}
	<br />
	Highlights (max 20): {fmt(v4.components?.highlights)}
	<br />
	Offense (max 10): {fmt(v4.components?.offense)}
{:else}
	Rating v4 not available for this game.
{/if}
<br />
