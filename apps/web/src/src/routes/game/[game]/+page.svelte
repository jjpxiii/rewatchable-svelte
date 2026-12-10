<script lang="ts">
	import { computeDefensiveBigPlays, computeOffensiveRating } from '../../../rating';
	import RatingValue from '../../../components/RatingValue.svelte';
	import {
		legacyDefensiveInfo,
		legacyOffensiveInfo,
		legacyScenarioInfo,
		legacyTotalInfo,
		ratingV2DefensiveInfo,
		ratingV2OffensiveInfo,
		ratingV2ScenarioInfo,
		ratingV2TotalInfo,
		ratingV3DefenseInfo,
		ratingV3OffenseInfo,
		ratingV3ScenarioInfo,
		ratingV3TotalInfo
	} from '$lib/rating-info';
	import type { PageProps } from './$types';

	const { data }: PageProps = $props();
	const v2 = $derived(data.gameStats.ratingsV2);
	const v3 = $derived(data.gameStats.ratingsV3);
	const fmt = (value: number | undefined) => (typeof value === 'number' ? value.toFixed(1) : '—');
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
{((data.gameStats.offense.offensiveExplosivePlays / data.gameStats.offense.totalPlays) * 100).toFixed(2)}
<br />
Big Play rate
{((data.gameStats.offense.offensiveBigPlays / data.gameStats.offense.totalPlays) * 100).toFixed(2)}
<br />
<RatingValue label="Offensive Rating" value={computeOffensiveRating(data.gameStats)} info={legacyOffensiveInfo} />
<br />
<br />
<h3>Defense</h3>
<RatingValue label="Defensive Big Plays" value={computeDefensiveBigPlays(data.gameStats)} info={legacyDefensiveInfo} />
<br />
<br />
<h3>Scenario</h3>
Home QB Rating {(data.gameStats?.offense?.homeQBR).toFixed(2)}
<br /> Away QB Rating {(data.gameStats?.offense?.awayQBR).toFixed(2)}
<br />
margin of victory {data.gameStats.scenario.marginOfVictory}
<br />
leadershipChange {data.gameStats.scenario.leadershipChange}
<br />
4th quarter {data.gameStats.scenario.fourthQuarterLeadershipChange}
<br />
<RatingValue label="Scenario Rating" value={data.gameStats.scenario.scenarioRating} info={legacyScenarioInfo} />
<br />
<RatingValue
	label="Total Rating"
	value={computeOffensiveRating(data.gameStats) * 1.5 +
		computeDefensiveBigPlays(data.gameStats) * 0.5 +
		data.gameStats.scenario.scenarioRating}
	info={legacyTotalInfo}
/>
<br />
<br />
<h3>Rating v2</h3>
{#if v2}
	<RatingValue label="Total (v2, 1–100)" value={v2.totalRating} info={ratingV2TotalInfo} />
	<br />
	<RatingValue label="Offense score" value={fmt(v2.offensiveRating)} info={ratingV2OffensiveInfo} />
	<br />
	<RatingValue label="Defense score" value={fmt(v2.defensiveRating)} info={ratingV2DefensiveInfo} />
	<br />
	<RatingValue label="Scenario score" value={fmt(v2.scenarioRating)} info={ratingV2ScenarioInfo} />
	<br />
	Raw total: {fmt(v2.rawTotalRating)}
{:else}
	Rating v2 not available for this game.
{/if}
<br />
<br />
<h3>Rating v3</h3>
{#if v3}
	<RatingValue label="Rating (v3, 1–100)" value={v3.rating} info={ratingV3TotalInfo} />
	<br />
	<RatingValue label="Offense (max 35)" value={fmt(v3.components?.offense)} info={ratingV3OffenseInfo} />
	<br />
	<RatingValue label="Defense (max 20)" value={fmt(v3.components?.defense)} info={ratingV3DefenseInfo} />
	<br />
	<RatingValue label="Scenario (max 44)" value={fmt(v3.components?.scenario)} info={ratingV3ScenarioInfo} />
{:else}
	Rating v3 not available for this game.
{/if}
<br />
