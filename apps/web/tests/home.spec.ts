import { expect, test } from '@playwright/test';
import { fakeGameStats } from '../src/src/lib/fake-game-stats';
import { sortGamesByV4, type GameSort } from '../src/src/lib/v4-pillars';

const getTopGameNameV4 = (key: GameSort) => sortGamesByV4(fakeGameStats, key)[0].fullName;

const expectFirstCardToBe = async (page: import('@playwright/test').Page, expectedName: string) => {
	await expect(page.getByTestId('game-card-name').first()).toContainText(expectedName);
};

test('home page renders game cards', async ({ page }) => {
	await page.goto('/');

	await expect(page).toHaveTitle('Rewatchable games');
	await expect(page.getByText('Sorted by v4 rating ⬇')).toBeVisible();
	await expect(page.getByTestId('game-card')).toHaveCount(fakeGameStats.length);
});

test('sorting buttons update the order', async ({ page }) => {
	await page.goto('/');

	await expectFirstCardToBe(page, getTopGameNameV4('v4'));

	// Clicks can land before hydration attaches handlers; retry until the
	// button shows active (its handler ran) and the top card matches. The
	// active-class check matters when the same game tops multiple orderings.
	const clickSortAndExpectFirst = async (buttonTestId: string, expectedName: string) => {
		await expect
			.poll(
				async () => {
					const button = page.getByTestId(buttonTestId);
					await button.click();
					await page.waitForTimeout(150);
					const cls = (await button.getAttribute('class')) ?? '';
					if (!cls.includes('bg-orange-400')) return '';
					return page.getByTestId('game-card-name').first().innerText();
				},
				{ timeout: 10000 }
			)
			.toContain(expectedName);
	};

	await clickSortAndExpectFirst('sort-scenario', getTopGameNameV4('drama'));
	const secondByDrama = sortGamesByV4(fakeGameStats, 'drama')[1].fullName;
	await expect(page.getByTestId('game-card-name').nth(1)).toContainText(secondByDrama);
	await clickSortAndExpectFirst('sort-tension', getTopGameNameV4('tension'));
	await clickSortAndExpectFirst('sort-highlights', getTopGameNameV4('highlights'));
	await clickSortAndExpectFirst('sort-offense', getTopGameNameV4('offense'));
});

test('responsive layout displays cards', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto('/');
	await expect(page.getByTestId('game-card')).toHaveCount(fakeGameStats.length);
});

test('navigation to game detail works', async ({ page }) => {
	await page.goto('/');
	await page.getByTestId('game-card').first().click();
	await expect(page).not.toHaveURL('/');
});

test('visual regression - home page', async ({ page }) => {
	await page.goto('/');
	// Wait for the game cards to be visible to ensure a stable screenshot
	await expect(page.getByTestId('game-card').first()).toBeVisible();
	await expect(page).toHaveScreenshot('home-page.png', {
		fullPage: true
	});
});
