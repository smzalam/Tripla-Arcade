import {
    type Board as EngineBoard,
    type Cell as EngineCell,
    type Coord,
    type CoordKey,
    type EdgeKey,
    SPECIALS,
    type Seat,
    type SpecialId,
    fromKey,
    getCell,
    toKey,
} from '@tripla/engine';
import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import Cell from './Cell';
import { cellLabel, cellSizeFor } from './layout';

interface BoardProps {
    board: EngineBoard;
    /** How each seat's piece is shown, e.g. { 0: 'X', 1: 'O' }; '' shows only the colour. */
    pieces: Readonly<Record<Seat, string>>;
    /** Cells the player may click right now. */
    playableCells: ReadonlySet<CoordKey>;
    /** Cells to highlight as the winning line or shape. */
    winningCells: ReadonlySet<CoordKey>;
    /** Cells to mark as destinations (e.g. where a selected duck would land). */
    targetCells?: ReadonlySet<CoordKey>;
    /** Drawn on top of a cell (e.g. a duck). */
    overlay?: (at: Coord) => ReactNode;
    /** Extra words for a cell's screen-reader label (e.g. ", your duck"). */
    describe?: (at: Coord, cell: EngineCell) => string;
    /** Pieces fall in from the top of their column (Connect 4). */
    dropAnimation?: boolean;
    onCellClick: (cell: Coord) => void;
}

const boardVariant = {
    hidden: { opacity: 0 },
    visible: {
        opacity: 1,
        transition: { delay: 0.2, when: 'beforeChildren', staggerChildren: 0.02 },
    },
};

const cellVariant = {
    hidden: { opacity: 0 },
    visible: { opacity: 1 },
};

/**
 * Draws any board from the engine: any size, void cells (gaps), special cells, and walls.
 * Every grid slot has the same size, so the wall overlay can use simple grid coordinates.
 */
function Board(props: BoardProps) {
    const {
        board,
        pieces,
        playableCells,
        winningCells,
        targetCells,
        overlay,
        describe,
        dropAnimation,
        onCellClick,
    } = props;
    const cellSize = cellSizeFor(board);

    const slots = [];
    for (let y = 0; y < board.height; y++) {
        for (let x = 0; x < board.width; x++) {
            const at = { x, y };
            const key = toKey(at);
            const cell = getCell(board, at);
            const label =
                cell?.piece === null || cell?.piece === undefined ? '' : pieces[cell.piece];
            slots.push(
                cell ? (
                    <motion.div key={key} variants={cellVariant} className="p-0.5 sm:p-1">
                        <Cell
                            sizeClass={cellSize}
                            piece={cell.piece}
                            label={label}
                            special={cell.special}
                            playable={playableCells.has(key)}
                            winning={winningCells.has(key)}
                            target={targetCells?.has(key)}
                            dropFrom={dropAnimation ? y + 1 : undefined}
                            overlay={overlay?.(at)}
                            ariaLabel={cellLabel(
                                at,
                                label,
                                `${cell.special ? `, special cell: ${SPECIALS[cell.special as SpecialId]?.name ?? cell.special}` : ''}${describe?.(at, cell) ?? ''}`,
                            )}
                            onClick={() => onCellClick(at)}
                        />
                    </motion.div>
                ) : (
                    // A void cell: an empty gap the same size as a cell.
                    <div key={key} className="p-0.5 sm:p-1" aria-hidden>
                        <div className={cellSize} />
                    </div>
                ),
            );
        }
    }

    return (
        <motion.div
            variants={boardVariant}
            initial="hidden"
            animate="visible"
            className="rounded-lg p-1 sm:p-3"
        >
            <div
                role="grid"
                aria-label={`Game board, ${board.width} by ${board.height}`}
                className="relative grid"
                style={{ gridTemplateColumns: `repeat(${board.width}, auto)` }}
            >
                {slots}
                <Walls board={board} />
            </div>
        </motion.div>
    );
}

/**
 * Walls, drawn as lines on top of the grid. A wall between two cells is a line through the
 * point between their centres, at right angles to the step from one to the other: along the
 * shared edge for side-by-side cells, a short slash across the corner for diagonal ones.
 */
function Walls({ board }: { board: EngineBoard }) {
    const walls = (Object.keys(board.walls) as EdgeKey[]).map((edge) => {
        const [a, b] = edge.split('|').map((k) => fromKey(k as CoordKey)) as [Coord, Coord];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const midX = (a.x + b.x) / 2 + 0.5;
        const midY = (a.y + b.y) / 2 + 0.5;
        const half = dx !== 0 && dy !== 0 ? 0.18 : 0.5; // diagonal walls are drawn shorter
        return {
            edge,
            x1: midX + dy * half,
            y1: midY - dx * half,
            x2: midX - dy * half,
            y2: midY + dx * half,
        };
    });
    if (walls.length === 0) return null;

    return (
        <svg
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox={`0 0 ${board.width} ${board.height}`}
            preserveAspectRatio="none"
            aria-hidden
        >
            {walls.map(({ edge, ...line }) => (
                <line
                    key={edge}
                    {...line}
                    className="stroke-accent"
                    strokeWidth={8}
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                />
            ))}
        </svg>
    );
}

export default Board;
