<script lang="ts">
	interface Props {
		emoji: string;
		label: string;
		value: number | undefined;
		max: number;
		color: string;
	}

	const { emoji, label, value, max, color }: Props = $props();

	const roundedValue = $derived(value === undefined ? undefined : Math.round(value));
	const pct = $derived(
		roundedValue === undefined ? 0 : Math.min(100, Math.max(0, (roundedValue / max) * 100))
	);
	const display = $derived(roundedValue === undefined ? '—' : String(roundedValue));
</script>

<div class="flex w-14 flex-col items-center">
	<svg viewBox="0 0 36 36" class="h-14 w-14" role="img" aria-label={`${label}: ${display}/${max}`}>
		<circle cx="18" cy="18" r="15.5" fill="none" stroke="#e5e7eb" stroke-width="3.5" />
		<circle
			cx="18"
			cy="18"
			r="15.5"
			fill="none"
			stroke={color}
			stroke-width="3.5"
			stroke-linecap="round"
			pathLength={100}
			stroke-dasharray={`${pct} 100`}
			transform="rotate(-90 18 18)"
		/>
		<text
			x="18"
			y="18"
			text-anchor="middle"
			dominant-baseline="central"
			font-size="10"
			font-weight="700"
			fill="#111827"
		>
			{display}
		</text>
	</svg>
	<span class="mt-0.5 text-center text-[10px] leading-tight text-gray-600">
		{emoji}
		{label}
	</span>
</div>
