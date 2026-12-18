import { fireEvent, render } from '@testing-library/svelte';
import type { Component } from 'svelte';
import { describe, it, expect } from 'vitest';
import Page from './+page.svelte';
import { fakeGameStats, FAKE_LAST_WEEK } from '../lib/fake-game-stats';
import type { PageProps } from './$types';

const HomePage = Page as unknown as Component<PageProps>;

describe('Home Page Snapshot', () => {
	it('matches the snapshot', () => {
		const { container } = render(HomePage, {
			props: {
				data: {
					gameStats: fakeGameStats,
					lastWeek: FAKE_LAST_WEEK,
					years: [2025]
				},
				params: {},
				form: null
			}
		});
		expect(container).toMatchSnapshot();
	});

	it('shows an empty state when a search has no matches', async () => {
		const page = render(HomePage, {
			props: {
				data: { gameStats: fakeGameStats, lastWeek: FAKE_LAST_WEEK, years: [2025] },
				params: {},
				form: null
			}
		});
		await fireEvent.input(page.getByPlaceholderText('Search games...'), {
			target: { value: 'no matching team' }
		});
		expect(page.getByText('No games match these filters.')).toBeTruthy();
		expect(page.queryAllByTestId('game-card')).toHaveLength(0);
	});

	it('sorts by the displayed scenario contribution when the gate changes the order', async () => {
		const [first, second] = fakeGameStats;
		const page = render(HomePage, {
			props: {
				data: {
					gameStats: [
						{ ...first, ratingsV4: { rating: 60, components: { drama: 42, offenseQualityGate: 0.5 } } },
						{ ...second, ratingsV4: { rating: 50, components: { drama: 35, offenseQualityGate: 1 } } }
					],
					lastWeek: FAKE_LAST_WEEK,
					years: [2025]
				},
				params: {},
				form: null
			}
		});
		expect(page.getAllByTestId('game-card-name')[0].textContent).toContain(first.fullName);
		await fireEvent.click(page.getByTestId('sort-scenario'));
		expect(page.getAllByTestId('game-card-name')[0].textContent).toContain(second.fullName);
	});
});
