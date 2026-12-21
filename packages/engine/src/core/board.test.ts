import { describe, expect, it } from 'vitest';
import {
    MapError,
    allCoords,
    buildBoard,
    emptyCoords,
    getCell,
    isBlocked,
    isFull,
    neighbours,
    setPiece,
} from './board';
import { ALL_DIRECTIONS, ORTHOGONAL_DIRECTIONS } from './coords';
import { drawBoard } from '../testing/boards';

describe('buildBoard', () => {
    it('builds a square map', () => {
        const board = buildBoard({ id: 'sq', name: 'Square', layout: ['...', '...', '...'] });
        expect(board.width).toBe(3);
        expect(board.height).toBe(3);
        expect(allCoords(board)).toHaveLength(9);
        expect(getCell(board, { x: 2, y: 2 })).toEqual({ piece: null, special: null });
    });

    it('leaves void cells out, making non-square maps', () => {
        const board = buildBoard({ id: 'donut', name: 'Donut', layout: ['...', '._.', '...'] });
        expect(allCoords(board)).toHaveLength(8);
        expect(getCell(board, { x: 1, y: 1 })).toBeUndefined();
    });

    it('treats positions off the map as missing', () => {
        const board = buildBoard({ id: 'sq', name: 'Square', layout: ['..', '..'] });
        expect(getCell(board, { x: -1, y: 0 })).toBeUndefined();
        expect(getCell(board, { x: 2, y: 0 })).toBeUndefined();
    });

    it('lists cells in reading order', () => {
        const board = buildBoard({ id: 'l', name: 'L', layout: ['._', '..'] });
        expect(allCoords(board)).toEqual([
            { x: 0, y: 0 },
            { x: 0, y: 1 },
            { x: 1, y: 1 },
        ]);
    });

    it('stores walls both ways round', () => {
        const board = buildBoard({
            id: 'w',
            name: 'Walled',
            layout: ['..', '..'],
            walls: [
                [
                    [0, 0],
                    [1, 0],
                ],
                [
                    [1, 1],
                    [0, 0],
                ], // diagonal, written "backwards"
            ],
        });
        expect(isBlocked(board, { x: 0, y: 0 }, { x: 1, y: 0 })).toBe(true);
        expect(isBlocked(board, { x: 1, y: 0 }, { x: 0, y: 0 })).toBe(true);
        expect(isBlocked(board, { x: 0, y: 0 }, { x: 1, y: 1 })).toBe(true);
        expect(isBlocked(board, { x: 0, y: 0 }, { x: 0, y: 1 })).toBe(false);
    });

    it('places special cells', () => {
        const board = buildBoard({
            id: 's',
            name: 'Special',
            layout: ['..'],
            specials: [{ at: [1, 0], id: 'moon-landing' }],
        });
        expect(getCell(board, { x: 1, y: 0 })?.special).toBe('moon-landing');
        expect(getCell(board, { x: 0, y: 0 })?.special).toBeNull();
    });

    describe('rejects broken maps', () => {
        const build = (overrides: object) => () =>
            buildBoard({ id: 'bad', name: 'Bad', layout: ['..', '..'], ...overrides });

        it('with no rows', () => expect(build({ layout: [] })).toThrow(MapError));
        it('with rows of different lengths', () =>
            expect(build({ layout: ['...', '..'] })).toThrow(/row 1 has length 2/));
        it('with unknown characters', () =>
            expect(build({ layout: ['.#', '..'] })).toThrow(/unknown character "#"/));
        it('with a wall touching a void cell', () =>
            expect(
                build({
                    layout: ['._'],
                    walls: [
                        [
                            [0, 0],
                            [1, 0],
                        ],
                    ],
                }),
            ).toThrow(/does not exist/));
        it('with a wall between cells that do not touch', () =>
            expect(
                build({
                    layout: ['...'],
                    walls: [
                        [
                            [0, 0],
                            [2, 0],
                        ],
                    ],
                }),
            ).toThrow(/not between neighbours/));
        it('with a special off the map', () =>
            expect(build({ specials: [{ at: [5, 5], id: 'x' }] })).toThrow(/not on a cell/));
    });
});

describe('setPiece', () => {
    it('returns a new board and leaves the old one unchanged', () => {
        const before = drawBoard(['..']);
        const after = setPiece(before, { x: 0, y: 0 }, 1);
        expect(getCell(after, { x: 0, y: 0 })?.piece).toBe(1);
        expect(getCell(before, { x: 0, y: 0 })?.piece).toBeNull();
    });

    it('can clear a piece', () => {
        const board = setPiece(drawBoard(['X.']), { x: 0, y: 0 }, null);
        expect(getCell(board, { x: 0, y: 0 })?.piece).toBeNull();
    });

    it('throws for a void cell', () => {
        expect(() => setPiece(drawBoard(['_.']), { x: 0, y: 0 }, 0)).toThrow();
    });
});

describe('emptyCoords / isFull', () => {
    it('finds the empty cells, ignoring void', () => {
        const board = drawBoard(['X._', 'O.O']);
        expect(emptyCoords(board)).toEqual([
            { x: 1, y: 0 },
            { x: 1, y: 1 },
        ]);
        expect(isFull(board)).toBe(false);
    });

    it('is full when no empty cells remain', () => {
        expect(isFull(drawBoard(['XO_', 'OX_']))).toBe(true);
    });
});

describe('neighbours', () => {
    const centre = { x: 1, y: 1 };

    it('includes all 8 around the centre of an open 3×3', () => {
        expect(neighbours(drawBoard(['...', '...', '...']), centre, ALL_DIRECTIONS)).toHaveLength(
            8,
        );
    });

    it('only includes the 4 orthogonal ones when asked', () => {
        expect(
            neighbours(drawBoard(['...', '...', '...']), centre, ORTHOGONAL_DIRECTIONS),
        ).toHaveLength(4);
    });

    it('skips void cells, cells off the map, and cells behind a wall', () => {
        const board = drawBoard(
            ['_..', '...', '...'],
            [
                [
                    [1, 1],
                    [2, 1],
                ],
            ],
        );
        const result = neighbours(board, centre, ALL_DIRECTIONS);
        expect(result).toHaveLength(6); // 8 minus the void (0,0) minus the walled-off (2,1)
        expect(result).not.toContainEqual({ x: 0, y: 0 });
        expect(result).not.toContainEqual({ x: 2, y: 1 });

        expect(neighbours(board, { x: 0, y: 1 }, ORTHOGONAL_DIRECTIONS)).toHaveLength(2); // left edge + void above
    });
});
