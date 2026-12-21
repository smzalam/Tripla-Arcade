import { motion } from 'framer-motion';

interface ModalButtonsProps {
    setModal: (open: boolean) => void;
    content: string;
}

const ModalButtons = ({ setModal, content }: ModalButtonsProps) => (
    <motion.button
        initial={{ background: 'var(--secondary)' }}
        whileHover={{ scale: 1.1, background: 'var(--accent)' }}
        onClick={() => setModal(true)}
        className="cursor-pointer text-text rounded-md h-max w-max px-10 py-3"
    >
        {content}
    </motion.button>
);

export default ModalButtons;
