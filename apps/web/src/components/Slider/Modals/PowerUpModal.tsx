import Modal from '../../Modal';

interface PowerUpModalProps {
    modal: boolean;
    setModal: (open: boolean) => void;
}

/** Placeholder: Phase 7 shows the player's daily power-up card here. */
const PowerUpModal = ({ modal, setModal }: PowerUpModalProps) => (
    <Modal openModal={modal} closeModal={() => setModal(false)}>
        <p className="p-10 text-text">Your daily power-up card will appear here.</p>
    </Modal>
);

export default PowerUpModal;
