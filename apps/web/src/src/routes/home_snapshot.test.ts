import { render } from '@testing-library/svelte';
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
});
