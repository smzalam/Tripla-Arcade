import {
    type Board,
    type MapDefinition,
    allCoords,
    buildBoard,
    getCell,
    isBlocked,
    setPiece,
} from '../../core/board';
import { type Coord, DIRECTIONS, type DirectionName, sameCoord, step } from '../../core/coords';
import { type GameDefinition, type GameResult, SEATS, type Seat, otherSeat } from '../../core/game';
import type { LineWinRule } from '../../core/lines';
import { type SpecialId, lineAfterMove, triggerSpecial } from '../../core/specials';

export const QUACK_QUAD = 'quack-quad';

/**
 * How Quack Quad is won (see docs/games.md):
 * - 'quad': a 2×2 square of your claimed cells (the usual rule)
 * - 'line': a line of your claimed cells (length and axes as in Tic Tac Toe)
 * - 'most': no early win; whoever has claimed more cells when the turn cap is reached
 * In every case, if nobody has won by the turn cap, the most claimed cells wins.
 */
export type QuackQuadWinRule = { readonly kind: 'quad' } | LineWinRule | { readonly kind: 'most' };

/** Ducks' start cells: two for each seat. */
export type QuackQuadStarts = Readonly<Record<Seat, readonly [Coord, Coord]>>;

export interface QuackQuadConfig {
    readonly map?: MapDefinition;
    readonly starts?: QuackQuadStarts;
    readonly winRule?: QuackQuadWinRule;
    /** Moves each player gets before the game is decided on claimed cells. Default 30. */
    readonly movesEach?: number;
}

/** Glide one of your ducks (0 or 1) in one of the 8 directions. */
export interface QuackQuadMove {
    readonly duck: 0 | 1;
    readonly direction: DirectionName;
}

export interface QuackQuadState {
    readonly gameType: typeof QUACK_QUAD;
    /** A cell's `piece` is the seat that has claimed it. */
    readonly board: Board;
    /** Where each seat's two ducks are. */
    readonly ducks: Readonly<Record<Seat, readonly [Coord, Coord]>>;
    readonly winRule: QuackQuadWinRule;
    readonly movesEach: number;
    /** How many moves each seat has made. */
    readonly moves: Readonly<Record<Seat, number>>;
    readonly turn: Seat;
    readonly result: GameResult;
    readonly history: readonly { readonly seat: Seat; readonly from: Coord; readonly to: Coord }[];
}

const PLAYING: GameResult = { status: 'playing' };
export const DIRECTION_NAMES = Object.keys(DIRECTIONS) as DirectionName[];

export const QUACK_QUAD_STANDARD_MAP: MapDefinition = {
    id: 'qq-standard',
    name: 'Pond',
    layout: ['......', '......', '......', '......', '......', '......'],
};

/** Each player's ducks start in two opposite corners. */
export const cornerStarts = (map: MapDefinition): QuackQuadStarts => {
    const w = map.layout[0]?.length ?? 0;
    const h = map.layout.length;
    return {
        0: [
            { x: 0, y: 0 },
            { x: w - 1, y: h - 1 },
        ],
        1: [
            { x: w - 1, y: 0 },
            { x: 0, y: h - 1 },
        ],
    };
};

const allDucks = (state: Pick<QuackQuadState, 'ducks'>): Coord[] => [
    ...state.ducks[0],
    ...state.ducks[1],
];

/**
 * Where a duck at `from` ends up gliding in `direction`: it keeps going until the next step
 * would leave the map, hit a void cell, cross a wall, or bump into any duck. Returns null if
 * it can't move at all.
 */
export const glideTarget = (
    state: Pick<QuackQuadState, 'board' | 'ducks'>,
    from: Coord,
    direction: DirectionName,
): Coord | null => {
    const d = DIRECTIONS[direction];
    const ducks = allDucks(state);
    let at = from;
    for (;;) {
        const next = step(at, d);
        const blocked =
            !getCell(state.board, next) ||
            isBlocked(state.board, at, next) ||
            ducks.some((c) => sameCoord(c, next));
        if (blocked) return sameCoord(at, from) ? null : at;
        at = next;
    }
};

const validMovesFor = (state: QuackQuadState, seat: Seat): QuackQuadMove[] =>
    ([0, 1] as const).flatMap((duck) =>
        DIRECTION_NAMES.filter(
            (direction) => glideTarget(state, state.ducks[seat][duck], direction) !== null,
        ).map((direction) => ({ duck, direction })),
    );

/** The 2×2 square of `seat`'s claims containing `at`, with no wall between any two of its cells, or null. */
export const findQuad = (board: Board, at: Coord, seat: Seat): Coord[] | null => {
    const offsets = [
        [0, 0],
        [-1, 0],
        [0, -1],
        [-1, -1],
    ] as const;
    for (const [ox, oy] of offsets) {
        const square = [
            { x: at.x + ox, y: at.y + oy },
            { x: at.x + ox + 1, y: at.y + oy },
            { x: at.x + ox, y: at.y + oy + 1 },
            { x: at.x + ox + 1, y: at.y + oy + 1 },
        ];
        if (!square.every((c) => getCell(board, c)?.piece === seat)) continue;
        const walled = square.some((a, i) =>
            square.slice(i + 1).some((b) => isBlocked(board, a, b)),
        );
        if (!walled) return square;
    }
    return null;
};

/** Any 2×2 quad of `seat`'s on the board. */
const findAnyQuad = (board: Board, seat: Seat): Coord[] | null => {
    for (const c of allCoords(board)) {
        const quad = getCell(board, c)?.piece === seat ? findQuad(board, c, seat) : null;
        if (quad) return quad;
    }
    return null;
};

/** The shape win after a move (see lineAfterMove: specials can complete shapes away from `to`). */
const shapeAfterMove = (
    board: Board,
    to: Coord,
    seat: Seat,
    rule: QuackQuadWinRule,
    fired: SpecialId | null,
): { winner: Seat; line: Coord[] } | null => {
    if (rule.kind === 'line') return lineAfterMove(board, to, seat, rule, fired);
    if (rule.kind !== 'quad') return null;
    if (fired === null || fired === 'rubicon') {
        const quad = findQuad(board, to, seat);
        return quad ? { winner: seat, line: quad } : null;
    }
    for (const s of [seat, otherSeat(seat)]) {
        const quad = findAnyQuad(board, s);
        if (quad) return { winner: s, line: quad };
    }
    return null;
};

export const claimsOf = (board: Board, seat: Seat): number =>
    allCoords(board).filter((c) => getCell(board, c)?.piece === seat).length;

/** The result when play stops without a shape win: most claimed cells wins. */
const byClaims = (board: Board): GameResult => {
    const [a, b] = [claimsOf(board, 0), claimsOf(board, 1)];
    return a === b ? { status: 'draw' } : { status: 'won', winner: a > b ? 0 : 1, line: null };
};

export const quackQuad: GameDefinition<QuackQuadState, QuackQuadMove, QuackQuadConfig> = {
    type: QUACK_QUAD,

    createState(config = {}) {
        const map = config.map ?? QUACK_QUAD_STANDARD_MAP;
        const starts = config.starts ?? cornerStarts(map);
        let board = buildBoard(map);
        // The cells the ducks start on are claimed by their owner.
        for (const seat of SEATS) for (const c of starts[seat]) board = setPiece(board, c, seat);
        return {
            gameType: QUACK_QUAD,
            board,
            ducks: { 0: [starts[0][0], starts[0][1]], 1: [starts[1][0], starts[1][1]] },
            winRule: config.winRule ?? { kind: 'quad' },
            movesEach: config.movesEach ?? 30,
            moves: { 0: 0, 1: 0 },
            turn: 0,
            result: PLAYING,
            history: [],
        };
    },

    getValidMoves(state, seat) {
        if (state.result.status !== 'playing' || seat !== state.turn) return [];
        return validMovesFor(state, seat);
    },

    applyMove(state, move, seat) {
        if (state.result.status !== 'playing') return { ok: false, error: 'game_over' };
        if (seat !== state.turn) return { ok: false, error: 'not_your_turn' };
        if ((move?.duck !== 0 && move?.duck !== 1) || !DIRECTION_NAMES.includes(move.direction)) {
            return { ok: false, error: 'invalid_move' };
        }

        const from = state.ducks[seat][move.duck];
        const to = glideTarget(state, from, move.direction);
        if (!to) return { ok: false, error: 'invalid_move' }; // the duck can't move that way

        // Claims (or flips) the landing cell, then sets off any special there.
        const special = triggerSpecial(setPiece(state.board, to, seat), to, seat);
        const board = special.board;
        const mine: [Coord, Coord] = [state.ducks[seat][0], state.ducks[seat][1]];
        mine[move.duck] = to;
        const moved: QuackQuadState = {
            ...state,
            board,
            ducks: seat === 0 ? { 0: mine, 1: state.ducks[1] } : { 0: state.ducks[0], 1: mine },
            moves:
                seat === 0
                    ? { 0: state.moves[0] + 1, 1: state.moves[1] }
                    : { 0: state.moves[0], 1: state.moves[1] + 1 },
            history: [...state.history, { seat, from, to }],
        };

        // A shape win ends the game at once.
        const win = shapeAfterMove(board, to, seat, state.winRule, special.fired);
        if (win) return { ok: true, state: { ...moved, result: { status: 'won', ...win } } };

        // Next turn: the opponent if they can move (and have moves left); otherwise they pass.
        const canPlay = (s: Seat) =>
            moved.moves[s] < state.movesEach && validMovesFor(moved, s).length > 0;
        const opponent = otherSeat(seat);
        if (special.extraTurn && canPlay(seat))
            return { ok: true, state: { ...moved, turn: seat } };
        if (canPlay(opponent)) return { ok: true, state: { ...moved, turn: opponent } };
        if (canPlay(seat)) return { ok: true, state: { ...moved, turn: seat } };
        // Nobody can move (turn cap reached, or boxed in): decided on claimed cells.
        return { ok: true, state: { ...moved, result: byClaims(board) } };
    },
};
