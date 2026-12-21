import { expect, test } from '@playwright/test';
import {
    errorsOf,
    hasEnded,
    joinRoom,
    newPlayer,
    openGames,
    openSection,
    playToEnd,
    roomCode,
} from './players';

test("two players play today's puzzle; it counts as an attempt and shows up in their progress", async ({
    browser,
}) => {
    const a = await newPlayer(browser);
    const b = await newPlayer(browser);

    // Today's card: a puzzle number and 5 attempts.
    await openGames(a);
    await expect(a.getByRole('heading', { name: /^Tripla #\d+/ })).toBeVisible();
    await expect(a.getByText('5 attempts today')).toBeVisible();

    // The Details modal shows how to win.
    await a.getByRole('button', { name: 'Details' }).click();
    await expect(a.getByText('How to win today:')).toBeVisible();
    await a.getByRole('button', { name: 'Close' }).first().click();

    // A daily room; B joins it.
    await a.getByRole('button', { name: "Play today's puzzle" }).click();
    const code = await roomCode(a);
    await joinRoom(b, code);
    for (const page of [a, b]) {
        await expect(page.getByText(/^Daily #\d+ · Attempt 1 of 5$/)).toBeVisible();
    }

    await playToEnd(a, b);
    await expect.poll(() => hasEnded(a), { timeout: 30_000 }).toBe(true);

    const aWon = (await a.getByText('You won!', { exact: true }).count()) > 0;
    const draw = (await a.getByText("It's a draw!", { exact: true }).count()) > 0;
    const winner = aWon ? a : b;
    const loser = aWon ? b : a;

    // Back on the menu, each player's day reflects the result.
    for (const page of [a, b]) {
        await page.getByRole('button', { name: /leave/i }).first().click();
        await openGames(page);
    }
    if (draw) {
        for (const page of [a, b])
            await expect(page.getByText(/1 of 5 attempts used/)).toBeVisible();
    } else {
        await expect(winner.getByText(/You won today's puzzle on attempt 1/)).toBeVisible();
        await expect(loser.getByText(/1 of 5 attempts used/)).toBeVisible();

        // The winner is on today's leaderboard, marked as them.
        await openSection(winner, 'Leaderboard');
        await expect(winner.getByRole('cell', { name: /\(you\)/ })).toBeVisible();
    }

    expect(errorsOf(a)).toEqual([]);
    expect(errorsOf(b)).toEqual([]);
});
