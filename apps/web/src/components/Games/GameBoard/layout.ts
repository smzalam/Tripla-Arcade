import type { Board, Coord } from '@tripla/engine';

/** Cell size for a board: big cells for small boards, smaller ones (and phone sizes) for big boards. */
export const cellSizeFor = (board: Pick<Board, 'width' | 'height'>): string => {
    const longest = Math.max(board.width, board.height);
    if (longest <= 3) return 'h-20 w-20 sm:h-28 sm:w-28 xl:h-32 xl:w-32';
    if (longest <= 7) return 'h-11 w-11 sm:h-16 sm:w-16 xl:h-20 xl:w-20';
    return 'h-8 w-8 sm:h-11 sm:w-11 xl:h-14 xl:w-14';
};

/** The screen-reader label of a cell. Tests look cells up by its "Row r, column c:" start. */
export const cellLabel = (at: Coord, text: string, extra = '') =>
    `Row ${at.y + 1}, column ${at.x + 1}: ${text || 'empty'}${extra}`;
