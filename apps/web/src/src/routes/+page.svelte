<script lang="ts">
	import { resolve } from '$app/paths';
	import GameCard from '../components/GameCard.svelte';
	import type { GameStats } from '../../../../shared/types';

	interface GameListProps {
		data: { gameStats: GameStats[]; lastWeek: number; years: number[] };
	}

	let sortOrder = $state('v4');
	let selectedWeek = $state(0);
	let searchTerm = $state('');

	const { data } = $props() as GameListProps;

	const gameStatsFiltered = $derived.by(() => {
		let filtered =
			selectedWeek > 0
				? data.gameStats.filter((game) => game.week === selectedWeek)
				: data.gameStats;
		if (searchTerm) {
			filtered = filtered.filter((game) =>
				game.fullName.toLowerCase().includes(searchTerm.toLowerCase())
			);
		}
		return filtered;
	});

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

	type StatTriple = { min: number; max: number; mean: number };

	const statisticsPerTeam = $derived.by(() => {
		const teams = [
			'ARI',
			'ATL',
			'BAL',
			'BUF',
			'CAR',
			'CHI',
			'CIN',
			'CLE',
			'DAL',
			'DEN',
			'DET',
			'GB',
			'HOU',
			'IND',
			'JAX',
			'KC',
			'LAC',
			'LAR',
			'LV',
			'MIA',
			'MIN',
			'NE',
			'NO',
			'NYG',
			'NYJ',
			'PHI',
			'PIT',
			'SEA',
			'SF',
			'TB',
			'TEN',
			'WSH'
		];
		const res: {
			teamName: string;
			total: StatTriple;
			offensive: StatTriple;
			defensive: StatTriple;
			scenario: StatTriple;
		}[] = [];
		teams.forEach((team) => {
			const gameStatsForTeam = data.gameStats.filter((gs) => gs.shortName.indexOf(team) > -1);
			const totalRatings = gameStatsForTeam.map((game) => game.totalRating);
			const totalMin = Math.min(...totalRatings);
			const totalMax = Math.max(...totalRatings);
			const totalMean = totalRatings.reduce((acc, rating) => acc + rating, 0) / totalRatings.length;

			const offensiveRatings = gameStatsForTeam.map((game) => game.offensiveRating);
			const offensiveMin = Math.min(...offensiveRatings);
			const offensiveMax = Math.max(...offensiveRatings);
			const offensiveMean =
				offensiveRatings.reduce((acc, rating) => acc + rating, 0) / offensiveRatings.length;

			const defensiveRatings = gameStatsForTeam.map((game) => game.defensiveBigPlays);
			const defensiveMin = Math.min(...defensiveRatings);
			const defensiveMax = Math.max(...defensiveRatings);
			const defensiveMean =
				defensiveRatings.reduce((acc, rating) => acc + rating, 0) / defensiveRatings.length;

			const scenarioRatings = gameStatsForTeam.map((game) => game.scenarioRating);
			const scenarioMin = Math.min(...scenarioRatings);
			const scenarioMax = Math.max(...scenarioRatings);
			const scenarioMean =
				scenarioRatings.reduce((acc, rating) => acc + rating, 0) / scenarioRatings.length;

			res.push({
				teamName: team,
				total: { min: totalMin, max: totalMax, mean: totalMean },
				offensive: { min: offensiveMin, max: offensiveMax, mean: offensiveMean },
				defensive: { min: defensiveMin, max: defensiveMax, mean: defensiveMean },
				scenario: { min: scenarioMin, max: scenarioMax, mean: scenarioMean }
			});
		});
		return res;
	});

	let teamSortKey = $state('totalMean');
	let teamSortDir = $state<'asc' | 'desc'>('desc');

	const toggleTeamSort = (key: string) => {
		if (teamSortKey === key) {
			teamSortDir = teamSortDir === 'asc' ? 'desc' : 'asc';
		} else {
			teamSortKey = key;
			teamSortDir = key === 'team' ? 'asc' : 'desc';
		}
	};

	const fmtStat = (value: number) => (Number.isFinite(value) ? String(Math.round(value)) : '—');

	const sortedTeamStats = $derived.by(() => {
		const dir = teamSortDir === 'asc' ? 1 : -1;
		const value = (stats: (typeof statisticsPerTeam)[number]): string | number => {
			switch (teamSortKey) {
				case 'team':
					return stats.teamName;
				case 'totalMin':
					return stats.total.min;
				case 'totalMax':
					return stats.total.max;
				case 'offensiveMin':
					return stats.offensive.min;
				case 'offensiveMax':
					return stats.offensive.max;
				case 'offensiveMean':
					return stats.offensive.mean;
				case 'defensiveMin':
					return stats.defensive.min;
				case 'defensiveMax':
					return stats.defensive.max;
				case 'defensiveMean':
					return stats.defensive.mean;
				case 'scenarioMin':
					return stats.scenario.min;
				case 'scenarioMax':
					return stats.scenario.max;
				case 'scenarioMean':
					return stats.scenario.mean;
				default:
					return stats.total.mean;
			}
		};
		return [...statisticsPerTeam].sort((a, b) => {
			const va = value(a);
			const vb = value(b);
			if (typeof va === 'string' || typeof vb === 'string') {
				return String(va).localeCompare(String(vb)) * dir;
			}
			const aBad = !Number.isFinite(va);
			const bBad = !Number.isFinite(vb);
			if (aBad && bBad) return 0;
			if (aBad) return 1;
			if (bBad) return -1;
			return (va - vb) * dir;
		});
	});
</script>

<svelte:head>
	<title>Rewatchable games</title>
	<meta name="description" content="Rewatchable games" />
</svelte:head>

<section>
	<div>
		<!-- <div class="flex gap-2 w-full">
    <p class="flex-grow-1 font-bold text-xl">
      Year {year}
    </p>
    <button
      class="px-2 py-1 border(gray-100 2) hover:bg-gray-200"
      onClick={() => setYear(2021)}
    >
      2021
    </button>
    <button
      class="px-2 py-1 border(gray-100 2) hover:bg-gray-200"
      onClick={() => setYear(2022)}
    >
      2022
    </button>
    <button
      class="px-2 py-1 border(gray-100 2) hover:bg-gray-200"
      onClick={() => setYear(2023)}
    >
      2023
    </button>
    <button
      class="px-2 py-1 border(gray-100 2) hover:bg-gray-200"
      onClick={() => setYear(2024)}
    >
      2024
    </button>
    <button
      class="px-2 py-1 border(gray-100 2) hover:bg-gray-200"
      onClick={() => setYear(2025)}
    >
      2025
    </button>
  </div> -->
		<div>
			<p class="grow font-bold text-xl">Year</p>
			<a class="px-2 py-1" href={resolve('/')}>All</a>
			{#each data.years as year (year)}
				<button class="px-2 py-1 border(gray-100 2) hover:bg-gray-200">
					<a href={resolve('/[year]', { year: String(year) })}>{year}</a>
				</button>
			{/each}
		</div>
		<div>
			<p class="grow font-bold text-xl">Weeks</p>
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
			<p class="grow font-bold text-xl">Search</p>
			<input type="text" placeholder="Search games..." bind:value={searchTerm} />
		</div>
		<div>
			<p class="grow font-bold text-xl">Statistics</p>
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
			class="grid grid-cols-1 gap-8 sm:gap-x-10! sm:grid-cols-2! lg:grid-cols-4! lg:gap-x-12! lg:gap-y-10!"
		>
			{#each gameStatsSorted as item (item.id)}
				<GameCard gameStats={item} />
			{/each}
		</div>
		<div>
			<p class="grow font-bold text-xl">Statistics by team</p>
			<p>Criteria : min / max / mean — click a column header to sort</p>
			{#snippet sortHeader(label: string, sortKey: string, align: 'left' | 'center' = 'center')}
				<th
					scope="col"
					aria-sort={teamSortKey === sortKey
						? teamSortDir === 'asc'
							? 'ascending'
							: 'descending'
						: 'none'}
					class="px-2 py-1 {align === 'left' ? 'text-left' : 'text-center'}"
				>
					<button
						type="button"
						class="font-semibold hover:bg-gray-200 px-1 py-0.5 rounded"
						onclick={() => toggleTeamSort(sortKey)}
					>
						{label}{teamSortKey === sortKey ? (teamSortDir === 'asc' ? ' ↑' : ' ↓') : ' ↕'}
					</button>
				</th>
			{/snippet}
			<div class="overflow-x-auto">
				<table class="text-sm">
					<thead>
						<tr>
							{@render sortHeader('Team', 'team', 'left')}
							{@render sortHeader('Total min', 'totalMin')}
							{@render sortHeader('Total max', 'totalMax')}
							{@render sortHeader('Total mean', 'totalMean')}
							{@render sortHeader('Offense min', 'offensiveMin')}
							{@render sortHeader('Offense max', 'offensiveMax')}
							{@render sortHeader('Offense mean', 'offensiveMean')}
							{@render sortHeader('Defense min', 'defensiveMin')}
							{@render sortHeader('Defense max', 'defensiveMax')}
							{@render sortHeader('Defense mean', 'defensiveMean')}
							{@render sortHeader('Scenario min', 'scenarioMin')}
							{@render sortHeader('Scenario max', 'scenarioMax')}
							{@render sortHeader('Scenario mean', 'scenarioMean')}
						</tr>
					</thead>
					<tbody>
						{#each sortedTeamStats as stats (stats.teamName)}
							<tr class="border-t border-gray-200">
								<th scope="row" class="px-2 py-1 text-left font-medium">{stats.teamName}</th>
								<td class="px-2 py-1 text-center">{fmtStat(stats.total.min)}</td>
								<td class="px-2 py-1 text-center">{fmtStat(stats.total.max)}</td>
								<td class="px-2 py-1 text-center">{fmtStat(stats.total.mean)}</td>
								<td class="px-2 py-1 text-center">{fmtStat(stats.offensive.min)}</td>
								<td class="px-2 py-1 text-center">{fmtStat(stats.offensive.max)}</td>
								<td class="px-2 py-1 text-center">{fmtStat(stats.offensive.mean)}</td>
								<td class="px-2 py-1 text-center">{fmtStat(stats.defensive.min)}</td>
								<td class="px-2 py-1 text-center">{fmtStat(stats.defensive.max)}</td>
								<td class="px-2 py-1 text-center">{fmtStat(stats.defensive.mean)}</td>
								<td class="px-2 py-1 text-center">{fmtStat(stats.scenario.min)}</td>
								<td class="px-2 py-1 text-center">{fmtStat(stats.scenario.max)}</td>
								<td class="px-2 py-1 text-center">{fmtStat(stats.scenario.mean)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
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
