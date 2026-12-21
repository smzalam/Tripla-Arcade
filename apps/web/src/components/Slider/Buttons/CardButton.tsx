import { motion } from 'framer-motion';

interface CardButtonProps {
    label: string;
    onClick: () => void;
    disabled?: boolean;
}

/** The big "Play!" / "Join!" buttons on a game card (these were PlayButton and JoinButton, which were identical). */
const CardButton = ({ label, onClick, disabled = false }: CardButtonProps) => (
    <motion.button
        initial={{ background: 'var(--background)' }}
        whileHover={disabled ? undefined : { scale: 1.1, background: 'var(--accent)' }}
        onClick={onClick}
        disabled={disabled}
        className="cursor-pointer disabled:cursor-wait disabled:opacity-60 bg-background rounded-md h-max w-max text-text px-10 py-2 text-2xl"
    >
        {label}
    </motion.button>
);

export default CardButton;
