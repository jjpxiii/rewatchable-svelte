<script lang="ts">
	import type { RatingInfo } from '$lib/rating-info';

	interface Props {
		label: string;
		value: string | number;
		info: RatingInfo;
	}

	const { label, value, info }: Props = $props();
</script>

<span
	class="group/rating relative inline-block cursor-help border-b border-dotted border-gray-400"
>
	{label}
	{value}
	<span
		class="pointer-events-none absolute left-0 top-full z-30 mt-1 hidden w-64 rounded-lg bg-gray-900 p-3 text-left text-xs font-normal leading-relaxed text-white shadow-xl group-hover/rating:block"
	>
		<span class="mb-1 block font-bold">{info.title}</span>
		<span class="mb-1 block">{info.summary}</span>
		{#each info.lines as line}
			<span class="block">• {line}</span>
		{/each}
	</span>
</span>
