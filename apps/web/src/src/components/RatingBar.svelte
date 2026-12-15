<script lang="ts">
	interface Props {
		label: string;
		value: number | undefined;
		max: number;
	}

	const { label, value, max }: Props = $props();

	const pct = $derived(value === undefined ? 0 : Math.min(100, Math.max(0, (value / max) * 100)));
	const display = $derived(value === undefined ? '—' : `${Math.round(value)}/${max}`);
</script>

<!-- span-based markup: this renders inside <p> on cards, where <div> is invalid HTML and breaks hydration -->
<span class="block py-0.5">
	<span class="flex items-baseline justify-between gap-2">
		<span>{label}</span>
		<span class="text-xs text-gray-500">{display}</span>
	</span>
	<span
		class="block h-2.5 w-full overflow-hidden rounded-full bg-gray-200"
		role="progressbar"
		aria-label={label}
		aria-valuenow={value === undefined ? 0 : Math.round(value)}
		aria-valuemin={0}
		aria-valuemax={max}
	>
		<span class="block h-full rounded-full bg-amber-500" style="width: {pct}%"></span>
	</span>
</span>
