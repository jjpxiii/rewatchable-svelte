<script lang="ts">
	import { favorites } from '$lib/favorites';
	import {
		legacyDefensiveInfo,
		legacyOffensiveInfo,
		legacyScenarioInfo,
		legacyTotalInfo,
		ratingV2TotalInfo,
		ratingV3TotalInfo
	} from '$lib/rating-info';
	import RatingValue from './RatingValue.svelte';
	import type { GameStats } from '../../../../shared/types';

	const { gameStats }: { gameStats: GameStats } = $props();

	const isFavorite = $derived.by(() => $favorites.includes(gameStats.id));

	const toggleFavorite = () => favorites.toggle(gameStats.id);
</script>

<div class="group relative" data-testid="game-card">
	<a href={`/game/${gameStats.id}`} class="block">
		<div
			class={`w-full bg-white rounded-xl border-2 border-gray-200 transition-all duration-500 relative`}
		>
			<p>
				<RatingValue label="Offensive Rating 🎯" value={gameStats.offensiveRating} info={legacyOffensiveInfo} />
				<br />
				<RatingValue label="Scenario Rating 🍿" value={gameStats.scenarioRating} info={legacyScenarioInfo} />
				<br />
				<RatingValue label="Defensive Big Plays 🚧" value={gameStats.defensiveBigPlays} info={legacyDefensiveInfo} />
				<br />
				<RatingValue label="Total Rating 🧮" value={gameStats.totalRating} info={legacyTotalInfo} />
				<br />
				<RatingValue label="Rating v2 🏆" value={gameStats.ratingsV2?.totalRating ?? '—'} info={ratingV2TotalInfo} />
				<br />
				<RatingValue label="Rating v3 📊" value={gameStats.ratingsV3?.rating ?? '—'} info={ratingV3TotalInfo} />
			</p>
			<div
				class="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-[rgba(255,255,255,0.6)] opacity-0 group-hover:opacity-100 transition-all duration-500"
			>
				Spoil me !
			</div>
		</div>
		<div class="flex items-center justify-between mt-3">
			<h3 class="text-lg text-gray-800 font-medium relative" data-testid="game-card-name">
				{gameStats.fullName} <br /> Week {gameStats.week}
			</h3>
		</div>
	</a>
	<button
		class={`absolute top-2 right-2 p-2 rounded-full text-sm shadow-sm transition z-10 ${
			isFavorite
				? 'bg-amber-600 text-white shadow-amber-200/60'
				: 'bg-white bg-opacity-80 text-amber-700 hover:bg-opacity-100'
		}`}
		aria-pressed={isFavorite}
		title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
		onclick={toggleFavorite}
	>
		<span class="block text-base leading-none" aria-hidden="true">🏈</span>
		<span class="sr-only">{isFavorite ? 'Remove from favorites' : 'Add to favorites'}</span>
	</button>
</div>
