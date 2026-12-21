import type { Coord, Seat } from '@tripla/engine';
import classNames from 'classnames';
import { motion } from 'framer-motion';

interface CellProps {
    sizeClass: string;
    piece: Seat | null;
    /** What to show for the piece (e.g. 'X'), or '' when empty. */
    label: string;
    special: string | null;
    /** True if clicking here is a valid move right now. */
    playable: boolean;
    winning: boolean;
    position: Coord;
    onClick: () => void;
}

const BACKGROUND: Record<'empty' | Seat, string> = {
    empty: 'bg-[#2a1e33]',
    0: 'bg-[#581c87]',
    1: 'bg-[#eab308]',
};

const BORDER: Record<'empty' | Seat, string> = {
    empty: 'border-[#ffffff]',
    0: 'border-[#a78bfa]',
    1: 'border-[#fcd34d]',
};

function Cell({ sizeClass, piece, label, special, playable, winning, position, onClick }: CellProps) {
    const look = piece ?? 'empty';
    const description = `Row ${position.y + 1}, column ${position.x + 1}: ${label || 'empty'}${special ? ', special cell' : ''}`;

    return (
        <motion.button
            type="button"
            whileHover={playable ? { scale: 1.1 } : undefined}
            whileTap={playable ? { scale: 0.95 } : undefined}
            onClick={onClick}
            disabled={!playable}
            aria-label={description}
            className={classNames(
                sizeClass,
                BACKGROUND[look],
                BORDER[look],
                'relative rounded-md border-8 border-solid flex place-items-center justify-center',
                playable ? 'cursor-pointer' : 'cursor-default',
                { 'ring-4 ring-accent ring-offset-2 ring-offset-stone-700': winning },
            )}
        >
            <span className="text-4xl text-text font-bold">{label}</span>
            {special && (
                <span className="absolute top-0 right-1 text-accent text-xl" title="Special cell" aria-hidden>
                    ★
                </span>
            )}
        </motion.button>
    );
}

export default Cell;
