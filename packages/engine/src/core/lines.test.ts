import { describe, expect, it } from 'vitest';
import { type LineWinRule, findAnyLine, findLineThrough } from './lines';
import { drawBoard } from '../testing/boards';

const THREE: LineWinRule = { kind: 'line', length: 3, axes: 'all' };

describe('findLineThrough', () => {
    it('finds a horizontal line, from any cell in it', () => {
        const board = drawBoard(['XXX', '...', '...']);
        const expected = [
            { x: 0, y: 0 },
            { x: 1, y: 0 },
            { x: 2, y: 0 },
        ];
        expect(findLineThrough(board, { x: 0, y: 0 }, THREE)).toEqual(expected);
        expect(findLineThrough(board, { x: 1, y: 0 }, THREE)).toEqual(expected);
        expect(findLineThrough(board, { x: 2, y: 0 }, THREE)).toEqual(expected);
    });

    it('finds a vertical line', () => {
        const board = drawBoard(['.O.', '.O.', '.O.']);
        expect(findLineThrough(board, { x: 1, y: 2 }, THREE)).toHaveLength(3);
    });

    it('finds a top-left → bottom-right diagonal', () => {
        const board = drawBoard(['X..', '.X.', '..X']);
        expect(findLineThrough(board, { x: 1, y: 1 }, THREE)).toEqual([
            { x: 0, y: 0 },
            { x: 1, y: 1 },
            { x: 2, y: 2 },
        ]);
    });

    it('finds a bottom-left → top-right diagonal', () => {
        const board = drawBoard(['..X', '.X.', 'X..']);
        expect(findLineThrough(board, { x: 2, y: 0 }, THREE)).toEqual([
            { x: 0, y: 2 },
            { x: 1, y: 1 },
            { x: 2, y: 0 },
        ]);
    });

    it('returns null when the line is too short', () => {
        expect(findLineThrough(drawBoard(['XX.', '...', '...']), { x: 0, y: 0 }, THREE)).toBeNull();
    });

    it("does not count the other player's pieces", () => {
        expect(findLineThrough(drawBoard(['XOX', '...', '...']), { x: 0, y: 0 }, THREE)).toBeNull();
    });

    it('returns null for an empty or void starting cell', () => {
        const board = drawBoard(['._']);
        expect(findLineThrough(board, { x: 0, y: 0 }, THREE)).toBeNull();
        expect(findLineThrough(board, { x: 1, y: 0 }, THREE)).toBeNull();
    });

    it('returns the whole run when it is longer than needed', () => {
        expect(findLineThrough(drawBoard(['XXXX']), { x: 0, y: 0 }, THREE)).toHaveLength(4);
    });

    describe('walls and void cells', () => {
        it('a wall inside the line breaks it', () => {
            const board = drawBoard(
                ['XXX'],
                [
                    [
                        [1, 0],
                        [2, 0],
                    ],
                ],
            );
            expect(findLineThrough(board, { x: 0, y: 0 }, THREE)).toBeNull();
        });

        it('a diagonal wall breaks a diagonal line', () => {
            const board = drawBoard(
                ['X..', '.X.', '..X'],
                [
                    [
                        [1, 1],
                        [2, 2],
                    ],
                ],
            );
            expect(findLineThrough(board, { x: 0, y: 0 }, THREE)).toBeNull();
        });

        it('a wall elsewhere does not matter', () => {
            const board = drawBoard(
                ['XXX', '...'],
                [
                    [
                        [0, 0],
                        [0, 1],
                    ],
                ],
            );
            expect(findLineThrough(board, { x: 0, y: 0 }, THREE)).toHaveLength(3);
        });

        it('a void cell breaks a line', () => {
            const board = drawBoard(['XX_XX']);
            expect(findLineThrough(board, { x: 0, y: 0 }, THREE)).toBeNull();
            expect(findLineThrough(board, { x: 4, y: 0 }, THREE)).toBeNull();
        });

        it('works on a non-square map', () => {
            // A plus-shaped map: only the middle row and column exist.
            const board = drawBoard(['_._', 'XXX', '_._']);
            expect(findLineThrough(board, { x: 1, y: 1 }, THREE)).toHaveLength(3);
        });
    });

    describe('axis sets', () => {
        const diagonal = drawBoard(['X..', '.X.', '..X']);
        const row = drawBoard(['XXX', '...', '...']);

        it('"orthogonal" ignores diagonals', () => {
            const rule: LineWinRule = { kind: 'line', length: 3, axes: 'orthogonal' };
            expect(findLineThrough(diagonal, { x: 0, y: 0 }, rule)).toBeNull();
            expect(findLineThrough(row, { x: 0, y: 0 }, rule)).not.toBeNull();
        });

        it('"diagonal" ignores rows and columns', () => {
            const rule: LineWinRule = { kind: 'line', length: 3, axes: 'diagonal' };
            expect(findLineThrough(row, { x: 0, y: 0 }, rule)).toBeNull();
            expect(findLineThrough(diagonal, { x: 0, y: 0 }, rule)).not.toBeNull();
        });
    });
});

describe('findAnyLine', () => {
    it("finds a seat's line anywhere on the board", () => {
        const board = drawBoard(['O..', 'XXX', 'O..']);
        expect(findAnyLine(board, 0, THREE)).toHaveLength(3);
        expect(findAnyLine(board, 1, THREE)).toBeNull();
    });
});
