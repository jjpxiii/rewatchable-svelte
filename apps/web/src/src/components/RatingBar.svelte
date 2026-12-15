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

<div class="py-0.5">
	<div class="flex items-baseline justify-between gap-2">
		<span>{label}</span>
		<span class="text-xs text-gray-500">{display}</span>
	</div>
	<div
		class="h-2.5 w-full overflow-hidden rounded-full bg-gray-200"
		role="progressbar"
		aria-label={label}
		aria-valuenow={value === undefined ? 0 : Math.round(value)}
		aria-valuemin={0}
		aria-valuemax={max}
	>
		<div class="h-full rounded-full bg-amber-500" style="width: {pct}%"></div>
	</div>
</div>
