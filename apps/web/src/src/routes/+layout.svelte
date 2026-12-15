<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { resolve } from '$app/paths';
	import { favorites } from '#lib/favorites';

	const { children } = $props() as { children: import('svelte').Snippet };
	onMount(() => favorites.initialize());
</script>

<div class="app">
	<!-- <Header /> -->
	<nav class="flex items-center justify-between gap-4 py-4">
		<a href={resolve('/')} class="text-lg font-semibold text-gray-900 hover:text-amber-700">
			Rewatchable Games
		</a>
		<a href={resolve('/favorites')} class="text-sm font-medium text-amber-700 hover:text-amber-800">
			Watch list ({$favorites.length})
		</a>
	</nav>

	<main>
		{@render children()}
	</main>

	<!-- <footer>
		<p>
			visit <a href="https://svelte.dev/docs/kit">svelte.dev/docs/kit</a> to learn about SvelteKit
		</p>
	</footer> -->
</div>

<!-- <style>
	.app {
		display: flex;
		flex-direction: column;
		min-height: 100vh;
	}

	main {
		flex: 1;
		display: flex;
		flex-direction: column;
		padding: 1rem;
		width: 100%;
		max-width: 64rem;
		margin: 0 auto;
		box-sizing: border-box;
	}

	footer {
		display: flex;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		padding: 12px;
	}

	footer a {
		font-weight: bold;
	}

	@media (min-width: 480px) {
		footer {
			padding: 12px 0;
		}
	}
</style> -->
