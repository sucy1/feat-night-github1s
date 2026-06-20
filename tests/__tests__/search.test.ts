import { chromium, Browser, Page } from 'playwright';

jest.setTimeout(60000);

let browser: Browser;
let page: Page;

const BASE_URL = 'http://localhost:8080';

beforeAll(async () => {
	browser = await chromium.launch();
});

afterAll(async () => {
	await browser.close();
});

beforeEach(async () => {
	page = await browser.newPage();
});

afterEach(async () => {
	await page.close();
});

describe('SearchBox', () => {
	it('should open search box with Ctrl+P shortcut', async () => {
		await page.goto(`${BASE_URL}/conwnet/github1s`);
		await page.waitForTimeout(5000);

		await page.click('div[role="application"]');
		await page.waitForTimeout(2000);

		await page.keyboard.press('Control+p');
		await page.waitForTimeout(1000);

		const searchBox = await page.$('.search-box-container');
		expect(searchBox).not.toBeNull();

		const isVisible = await searchBox?.isVisible();
		expect(isVisible).toBe(true);

		const inputEl = await page.$('.search-box-input');
		expect(inputEl).not.toBeNull();
	});

	it('should close search box with Escape key', async () => {
		await page.goto(`${BASE_URL}/conwnet/github1s`);
		await page.waitForTimeout(5000);

		await page.click('div[role="application"]');
		await page.waitForTimeout(2000);

		await page.keyboard.press('Control+p');
		await page.waitForTimeout(1000);

		const searchBox = await page.$('.search-box-container');
		const visibleBefore = await searchBox?.isVisible();
		expect(visibleBefore).toBe(true);

		await page.keyboard.press('Escape');
		await page.waitForTimeout(500);

		const visibleAfter = await searchBox?.isVisible();
		expect(visibleAfter).toBe(false);
	});

	it('should show search input and results container', async () => {
		await page.goto(`${BASE_URL}/conwnet/github1s`);
		await page.waitForTimeout(5000);

		await page.click('div[role="application"]');
		await page.waitForTimeout(2000);

		await page.keyboard.press('Control+p');
		await page.waitForTimeout(1000);

		const inputWrapper = await page.$('.search-box-input-wrapper');
		expect(inputWrapper).not.toBeNull();

		const resultsEl = await page.$('.search-box-results');
		expect(resultsEl).not.toBeNull();
	});
});
