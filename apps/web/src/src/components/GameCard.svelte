<script lang="ts">
	import { resolve } from '$app/paths';
	import { favorites } from '#lib/favorites';
	import RatingRing from './RatingRing.svelte';
	import { effectivePillars } from '#lib/v4-pillars';
	import type { GameStats } from '../../../../shared/types';

	const { gameStats }: { gameStats: GameStats } = $props();

	const v4Rating = $derived(gameStats.ratingsV4?.rating);
	const pillars = $derived(effectivePillars(gameStats.ratingsV4?.components));
	const v4TierClass = $derived(
		v4Rating === undefined
			? 'text-gray-400'
			: v4Rating >= 70
				? 'text-emerald-500'
				: v4Rating >= 50
					? 'text-amber-500'
					: v4Rating >= 30
						? 'text-orange-600'
						: 'text-red-500'
	);

	const isFavorite = $derived.by(() => $favorites.includes(gameStats.id));

	const toggleFavorite = () => favorites.toggle(gameStats.id);
</script>

<div class="group relative" data-testid="game-card">
	<a href={resolve('/game/[game]', { game: gameStats.id })} class="block">
		<div
			class="w-full bg-white rounded-xl border-2 border-gray-200 transition-all duration-500 relative"
		>
			<div class="flex items-baseline gap-2 px-2 pt-2">
				<span class="text-4xl font-extrabold {v4TierClass}">
					{v4Rating === undefined ? '—' : Math.round(v4Rating)}
				</span>
				<span class="text-sm font-medium text-gray-500">🧪</span>
			</div>
			<div class="flex justify-between px-2 pb-2 pt-1">
				<RatingRing
					emoji="🍿"
					label="Scenario"
					value={pillars?.drama.value ?? gameStats.ratingsV4?.components?.drama}
					max={pillars?.drama.max ?? 50}
					color="#f59e0b"
				/>
				<RatingRing
					emoji="⚡"
					label="Tension"
					value={pillars?.tension.value ?? gameStats.ratingsV4?.components?.tension}
					max={pillars?.tension.max ?? 20}
					color="#06b6d4"
				/>
				<RatingRing
					emoji="🎞"
					label="Highlights"
					value={pillars?.highlights.value ?? gameStats.ratingsV4?.components?.highlights}
					max={pillars?.highlights.max ?? 20}
					color="#8b5cf6"
				/>
				<RatingRing
					emoji="🎯"
					label="Offense"
					value={pillars?.offense.value ?? gameStats.ratingsV4?.components?.offense}
					max={pillars?.offense.max ?? 10}
					color="#22c55e"
				/>
			</div>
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
