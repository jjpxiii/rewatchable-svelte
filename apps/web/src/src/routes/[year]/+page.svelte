<script lang="ts">
	import { resolve } from '$app/paths';
	import GameCard from '../../components/GameCard.svelte';
	import type { GameStats } from '../../../../../shared/types';

	interface GameListProps {
		data: { gameStats: GameStats[]; lastWeek: number; year: number; years: number[] };
	}

	let sortOrder = $state('v4');
	// let selectedYear = $state(5);
	let selectedWeek = $state(0);

	const { data } = $props() as GameListProps;

	const gameStatsFiltered = $derived.by(() =>
		selectedWeek > 0 ? data.gameStats.filter((game) => game.week === selectedWeek) : data.gameStats
	);

	const v4Primary = (game: GameStats): number =>
		sortOrder === 'v4'
			? (game.ratingsV4?.rating ?? -1)
			: (game.ratingsV4?.components?.[sortOrder] ?? -1);
	// Tie-break: overall rating for pillar sorts, highlights for the rating sort itself.
	const v4Secondary = (game: GameStats): number =>
		sortOrder === 'v4'
			? (game.ratingsV4?.components?.highlights ?? -1)
			: (game.ratingsV4?.rating ?? -1);

	const gameStatsSorted = $derived.by(() =>
		[...gameStatsFiltered].sort(
			(a, b) => v4Primary(b) - v4Primary(a) || v4Secondary(b) - v4Secondary(a)
		)
	);

	const statistics = $derived.by(() => {
		const totalRatings = gameStatsFiltered.map((game) => game.totalRating);
		const totalMin = Math.min(...totalRatings);
		const totalMax = Math.max(...totalRatings);
		const totalMean = totalRatings.reduce((acc, rating) => acc + rating, 0) / totalRatings.length;

		const offensiveRatings = gameStatsFiltered.map((game) => game.offensiveRating);
		const offensiveMin = Math.min(...offensiveRatings);
		const offensiveMax = Math.max(...offensiveRatings);
		const offensiveMean =
			offensiveRatings.reduce((acc, rating) => acc + rating, 0) / offensiveRatings.length;

		const defensiveRatings = gameStatsFiltered.map((game) => game.defensiveBigPlays);
		const defensiveMin = Math.min(...defensiveRatings);
		const defensiveMax = Math.max(...defensiveRatings);
		const defensiveMean =
			defensiveRatings.reduce((acc, rating) => acc + rating, 0) / defensiveRatings.length;

		const scenarioRatings = gameStatsFiltered.map((game) => game.scenarioRating);
		const scenarioMin = Math.min(...scenarioRatings);
		const scenarioMax = Math.max(...scenarioRatings);
		const scenarioMean =
			scenarioRatings.reduce((acc, rating) => acc + rating, 0) / scenarioRatings.length;

		return {
			total: { min: Math.round(totalMin), max: Math.round(totalMax), mean: Math.round(totalMean) },
			offensive: {
				min: Math.round(offensiveMin),
				max: Math.round(offensiveMax),
				mean: Math.round(offensiveMean)
			},
			defensive: {
				min: Math.round(defensiveMin),
				max: Math.round(defensiveMax),
				mean: Math.round(defensiveMean)
			},
			scenario: {
				min: Math.round(scenarioMin),
				max: Math.round(scenarioMax),
				mean: Math.round(scenarioMean)
			}
		};
	});
</script>

<svelte:head>
	<title>Rewatchable games</title>
	<meta name="description" content="Rewatchable games" />
</svelte:head>

<section>
	<div>
		<div>
			<p class="flex-grow-1 font-bold text-xl">Year</p>
			<a class="px-2 py-1" href={resolve('/')}>All</a>
			{#each data.years as year (year)}
				<button
					class="px-2 py-1 border(gray-100 2) hover:bg-gray-200 {data.year === year
						? 'bg-orange-400 text-white'
						: ''}"
				>
					<a href={resolve('/[year]', { year: String(year) })}>{year}</a>
				</button>
			{/each}
		</div>
		<div>
			<p class="flex-grow-1 font-bold text-xl">Weeks</p>
			{#each { length: data.lastWeek + 1 }, i (i)}
				<button
					class="px-2 py-1 border(gray-100 2) hover:bg-gray-200 {selectedWeek === i
						? 'bg-orange-400 text-white'
						: ''}"
					onclick={() => (selectedWeek = i)}
				>
					{i === 0 ? 'All' : i}
				</button>
			{/each}
		</div>
		<div>
			<p class="flex-grow-1 font-bold text-xl">Statistics</p>
			<p>Criteria : min / max / mean</p>
			<p>
				Total : {statistics.total.min} / {statistics.total.max} / {statistics.total.mean}
			</p>
			<p>
				Offense: {statistics.offensive.min} / {statistics.offensive.max} / {statistics.offensive
					.mean}
			</p>
			<p>
				Defense: {statistics.defensive.min} / {statistics.defensive.max} / {statistics.defensive
					.mean}
			</p>
			<p>
				Scenario: {statistics.scenario.min} / {statistics.scenario.max} / {statistics.scenario.mean}
			</p>
		</div>
		<br />
		<div class="flex gap-2 w-full">
			<p class="flex-grow-1 font-bold text-xl">
				Sorted by {sortOrder} rating ⬇
			</p>
			<button
				class="px-2 py-1 border(gray-100 2) hover:bg-gray-200 {sortOrder === 'v4'
					? 'bg-orange-400 text-white'
					: ''}"
				data-testid="sort-v4"
				onclick={() => (sortOrder = 'v4')}
			>
				Rating v4 🧪 ⬇
			</button>
			<button
				class="px-2 py-1 border(gray-100 2) hover:bg-gray-200 {sortOrder === 'drama'
					? 'bg-orange-400 text-white'
					: ''}"
				data-testid="sort-scenario"
				onclick={() => (sortOrder = 'drama')}
			>
				Scenario 🍿 ⬇
			</button>
			<button
				class="px-2 py-1 border(gray-100 2) hover:bg-gray-200 {sortOrder === 'tension'
					? 'bg-orange-400 text-white'
					: ''}"
				data-testid="sort-tension"
				onclick={() => (sortOrder = 'tension')}
			>
				Tension ⚡ ⬇
			</button>
			<button
				class="px-2 py-1 border(gray-100 2) hover:bg-gray-200 {sortOrder === 'highlights'
					? 'bg-orange-400 text-white'
					: ''}"
				data-testid="sort-highlights"
				onclick={() => (sortOrder = 'highlights')}
			>
				Highlights 🎞 ⬇
			</button>
			<button
				class="px-2 py-1 border(gray-100 2) hover:bg-gray-200 {sortOrder === 'offense'
					? 'bg-orange-400 text-white'
					: ''}"
				data-testid="sort-offense"
				onclick={() => (sortOrder = 'offense')}
			>
				Offense 🎯 ⬇
			</button>
		</div>
		<br />

		<div
			class="grid grid-cols-1 gap-8 sm:!gap-x-10 sm:!grid-cols-2 lg:!grid-cols-4 lg:!gap-x-12 lg:!gap-y-10"
		>
			{#each gameStatsSorted as item (item.id)}
				<GameCard gameStats={item} />
			{/each}
		</div>
	</div>
</section>

<!-- <style>
	section {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		flex: 0.6;
	}

	h1 {
		width: 100%;
	}

	.welcome {
		display: block;
		position: relative;
		width: 100%;
		height: 0;
		padding: 0 0 calc(100% * 495 / 2048) 0;
	}

	.welcome img {
		position: absolute;
		width: 100%;
		height: 100%;
		top: 0;
		display: block;
	}
</style> -->
