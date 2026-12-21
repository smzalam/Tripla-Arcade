import type { Seat } from '@tripla/engine';
import classNames from 'classnames';
import { motion, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';
import { specialIcon } from '../../../lib/specials';

export interface CellProps {
    sizeClass: string;
    /** Whose piece (or claim) is here, which sets the colours. */
    piece: Seat | null;
    /** What to show for the piece (e.g. 'X'), or '' for nothing. */
    label: string;
    special: string | null;
    /** True if clicking here is a valid move right now. */
    playable: boolean;
    winning: boolean;
    /** A highlighted destination (e.g. where a duck would land). */
    target?: boolean;
    /** Faded out (e.g. a small board you can't play in right now). */
    dim?: boolean;
    /** Animate the label falling in from this many cells above (Connect 4). */
    dropFrom?: number;
    /** Drawn on top of the cell (e.g. a duck). */
    overlay?: ReactNode;
    ariaLabel: string;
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

function Cell(props: CellProps) {
    const {
        sizeClass,
        piece,
        label,
        special,
        playable,
        winning,
        target,
        dim,
        dropFrom,
        overlay,
        ariaLabel,
        onClick,
    } = props;
    const reduceMotion = useReducedMotion();
    const look = piece ?? 'empty';

    return (
        <motion.button
            type="button"
            whileHover={playable && !reduceMotion ? { scale: 1.08 } : undefined}
            whileTap={playable && !reduceMotion ? { scale: 0.95 } : undefined}
            onClick={onClick}
            disabled={!playable}
            aria-label={ariaLabel}
            className={classNames(
                sizeClass,
                BACKGROUND[look],
                BORDER[look],
                'relative rounded-md border-4 sm:border-8 border-solid flex place-items-center justify-center overflow-visible',
                'focus-visible:outline focus-visible:outline-4 focus-visible:outline-accent',
                playable ? 'cursor-pointer' : 'cursor-default',
                {
                    'ring-4 ring-accent ring-offset-2 ring-offset-stone-700': winning,
                    'outline-dashed outline-4 outline-accent': target && !winning,
                    'opacity-40': dim,
                },
            )}
        >
            {label && (
                <motion.span
                    key={label}
                    initial={
                        dropFrom && !reduceMotion
                            ? { y: `-${dropFrom * 120}%`, opacity: 0.6 }
                            : false
                    }
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 22 }}
                    className="text-2xl sm:text-4xl text-text font-bold"
                >
                    {label}
                </motion.span>
            )}
            {overlay}
            {special && (
                <span
                    className="absolute top-0 right-1 text-accent text-base sm:text-xl"
                    aria-hidden
                >
                    {specialIcon(special)}
                </span>
            )}
        </motion.button>
    );
}

export default Cell;
