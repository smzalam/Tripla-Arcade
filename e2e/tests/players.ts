import { type Browser, type Locator, type Page, expect } from '@playwright/test';

/** A player: their own browser context, so their own guest session cookie. */
export async function newPlayer(browser: Browser): Promise<Page> {
    const context = await browser.newContext();
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
    });
    (page as Page & { errors: string[] }).errors = errors;
    await page.goto('/');
    return page;
}

/** Errors the page logged or threw. */
export const errorsOf = (page: Page): string[] =>
    (page as Page & { errors?: string[] }).errors ?? [];

/** Opens a section from the menu (scoped to the nav: other buttons share some of these names). */
export const openSection = (page: Page, name: 'Games' | 'Leaderboard' | 'Guide' | 'Profile') =>
    page.getByRole('navigation').getByRole('button', { name, exact: true }).click();

export const openGames = (page: Page) => openSection(page, 'Games');

/** Reads the six-character code off the waiting screen. */
export async function roomCode(page: Page): Promise<string> {
    await expect(page.getByText('Room Code:')).toBeVisible();
    const code = await page.locator('text=/^[A-Z2-9]{6}$/').first().textContent();
    return (code ?? '').trim();
}

export async function joinRoom(page: Page, code: string) {
    await openGames(page);
    await page.getByRole('button', { name: 'Join a friend' }).click();
    await page.getByLabel('Room code').fill(code);
    await page.getByRole('button', { name: 'Join Game' }).click();
}

/** The cell at row r, column c (1-based, as screen readers hear it). */
export const cell = (page: Page, row: number, column: number): Locator =>
    page.locator(`button[aria-label^="Row ${row}, column ${column}:"]`);

export const isMyTurn = async (page: Page) =>
    (await page.getByText('Your turn', { exact: true }).count()) > 0;

export const hasEnded = async (page: Page) =>
    (await page.getByText(/^(You won!|.+ won\.|It's a draw!)$/).count()) > 0;

const pick = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)]!;

const enabledCells = (page: Page, filter = '') =>
    page.locator(`button[aria-label^="Row "]${filter}:not([disabled])`).all();

/**
 * Plays whatever game the room is on to the end: random legal moves for board games,
 * typing the passage for Quill Thrill.
 */
export async function playToEnd(a: Page, b: Page, limitMs = 150_000) {
    const passage = a.getByLabel('Passage', { exact: true });
    const firstSign = await Promise.race([
        passage.waitFor().then(() => 'race' as const),
        a
            .getByText('Your turn', { exact: true })
            .waitFor()
            .then(() => 'turns' as const),
        b
            .getByText('Your turn', { exact: true })
            .waitFor()
            .then(() => 'turns' as const),
    ]);

    if (firstSign === 'race') {
        const text = ((await passage.textContent()) ?? '').trim();
        for (const page of [a, b]) {
            const box = page.getByLabel('Type the passage here');
            await expect(box).toBeEnabled();
            await box.focus();
            // ~16 characters a second: below the server's "too fast" limit.
            await page.keyboard.type(text, { delay: 60 });
        }
        return;
    }

    const start = Date.now();
    while (!(await hasEnded(a)) && Date.now() - start < limitMs) {
        const page = (await isMyTurn(a)) ? a : (await isMyTurn(b)) ? b : null;
        if (!page) {
            await a.waitForTimeout(100);
            continue;
        }
        const ducks = await enabledCells(page, '[aria-label*="your duck"]');
        if (ducks.length > 0) {
            await pick(ducks).click();
            const targets = await enabledCells(page, '[aria-label*="glide here"]');
            if (targets.length === 0) continue; // that duck is stuck: pick another
            await pick(targets).click();
        } else {
            const cells = await enabledCells(page);
            if (cells.length === 0) {
                await page.waitForTimeout(100);
                continue;
            }
            await pick(cells).click();
        }
        await page.waitForTimeout(100);
    }
}
