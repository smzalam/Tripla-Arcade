import { expect, test } from '@playwright/test';
import { cell, errorsOf, joinRoom, newPlayer, openGames, roomCode } from './players';

test('two players play a practice Tic Tac Toe game to a win, then a rematch', async ({
    browser,
}) => {
    const a = await newPlayer(browser);
    const b = await newPlayer(browser);

    // A creates a practice room; B joins with the code.
    await openGames(a);
    await a.getByRole('button', { name: 'Practise Tic Tac Toe' }).click();
    const code = await roomCode(a);
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    await joinRoom(b, code);

    await expect(a.getByText("Practice · doesn't count")).toBeVisible();
    await expect(b.getByText("Practice · doesn't count")).toBeVisible();

    // The host moves first.
    await expect(a.getByText('Your turn', { exact: true })).toBeVisible();
    await expect(b.getByText(/'s turn$/)).toBeVisible();

    // A takes the top row; B plays the middle row.
    const moves: [typeof a, number, number][] = [
        [a, 1, 1],
        [b, 2, 1],
        [a, 1, 2],
        [b, 2, 2],
        [a, 1, 3],
    ];
    for (const [page, row, column] of moves) {
        await expect(page.getByText('Your turn', { exact: true })).toBeVisible();
        await cell(page, row, column).click();
    }

    await expect(a.getByText('You won!', { exact: true })).toBeVisible();
    await expect(b.getByText(/ won\.$/)).toBeVisible();

    // Both ask for a rematch: a new game starts with the seats swapped, so B moves first.
    await a.getByRole('button', { name: /rematch/i }).click();
    await b.getByRole('button', { name: /rematch/i }).click();
    await expect(b.getByText('Your turn', { exact: true })).toBeVisible();
    await expect(cell(a, 1, 1)).toHaveAttribute('aria-label', /empty/);

    // Leaving mid-game asks first, then forfeits.
    await a.getByRole('button', { name: /leave/i }).first().click();
    await expect(a.getByText(/Leave now\? The game is still going/)).toBeVisible();
    await a.getByRole('button', { name: 'Leave and forfeit' }).click();
    await expect(b.getByText('Your opponent left the game, so you win!')).toBeVisible();

    expect(errorsOf(a)).toEqual([]);
    expect(errorsOf(b)).toEqual([]);
});
