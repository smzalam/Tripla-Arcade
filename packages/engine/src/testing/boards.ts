// Test-only helpers (not exported from the package).
import { type Board, type MapDefinition, buildBoard, setPiece } from '../core/board';
import type { Seat } from '../core/game';

const PIECES: Record<string, Seat> = { X: 0, O: 1 };

/**
 * Builds a board from a picture, so a test reads like the board it describes:
 *   '.' empty cell   '_' void   'X' seat 0's piece   'O' seat 1's piece
 */
export const drawBoard = (rows: string[], walls: MapDefinition['walls'] = []): Board => {
    const layout = rows.map((row) => row.replace(/[XO]/g, '.'));
    let board = buildBoard({ id: 'test', name: 'Test', layout, walls });
    rows.forEach((row, y) =>
        [...row].forEach((char, x) => {
            const seat = PIECES[char];
            if (seat !== undefined) board = setPiece(board, { x, y }, seat);
        }),
    );
    return board;
};
