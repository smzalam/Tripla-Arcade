/**
 * A position on a board. x = column (0 = left), y = row (0 = top).
 */
export interface Coord {
    readonly x: number;
    readonly y: number;
}

/** A coordinate as a string, e.g. "2,1". Used as an object key so state stays plain JSON. */
export type CoordKey = `${number},${number}`;

export const toKey = (c: Coord): CoordKey => `${c.x},${c.y}`;

export const fromKey = (k: CoordKey): Coord => {
    const [x, y] = k.split(',').map(Number) as [number, number];
    return { x, y };
};

export const coord = (x: number, y: number): Coord => ({ x, y });

export const sameCoord = (a: Coord, b: Coord): boolean => a.x === b.x && a.y === b.y;

/** A one-step move: dx/dy are each -1, 0 or 1. */
export interface Direction {
    readonly dx: number;
    readonly dy: number;
}

export const DIRECTIONS = {
    N: { dx: 0, dy: -1 },
    NE: { dx: 1, dy: -1 },
    E: { dx: 1, dy: 0 },
    SE: { dx: 1, dy: 1 },
    S: { dx: 0, dy: 1 },
    SW: { dx: -1, dy: 1 },
    W: { dx: -1, dy: 0 },
    NW: { dx: -1, dy: -1 },
} as const satisfies Record<string, Direction>;

export type DirectionName = keyof typeof DIRECTIONS;

export const ORTHOGONAL_DIRECTIONS: readonly Direction[] = [
    DIRECTIONS.N,
    DIRECTIONS.E,
    DIRECTIONS.S,
    DIRECTIONS.W,
];

export const DIAGONAL_DIRECTIONS: readonly Direction[] = [
    DIRECTIONS.NE,
    DIRECTIONS.SE,
    DIRECTIONS.SW,
    DIRECTIONS.NW,
];

export const ALL_DIRECTIONS: readonly Direction[] = [
    ...ORTHOGONAL_DIRECTIONS,
    ...DIAGONAL_DIRECTIONS,
];

export const step = (c: Coord, d: Direction, times = 1): Coord => ({
    x: c.x + d.dx * times,
    y: c.y + d.dy * times,
});

export const opposite = (d: Direction): Direction => ({ dx: -d.dx, dy: -d.dy });

/** True if a and b touch, including diagonally (and are not the same cell). */
export const areNeighbours = (a: Coord, b: Coord): boolean => {
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    return dx <= 1 && dy <= 1 && dx + dy > 0;
};
