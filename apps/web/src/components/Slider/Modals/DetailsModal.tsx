import type { GameInfo } from '../../../lib/games';
import Modal from '../../Modal';

interface DetailsModalProps {
    modal: boolean;
    setModal: (open: boolean) => void;
    game: GameInfo;
}

/** Placeholder: Phase 7 fills this with today's map, win rule and special cells. */
const DetailsModal = ({ modal, setModal, game }: DetailsModalProps) => (
    <Modal openModal={modal} closeModal={() => setModal(false)}>
        <div className="flex justify-center items-stretch flex-row flex-nowrap content-center h-full gap-[5px] p-[15px]">
            <div className="order-none grow-[2] self-auto">
                <span className="text-4xl text-white mt-8">{game.name}</span>
                <div className="w-5/6 border-white border-2 rounded-md mb-10">
                    <img className="w-full h-full" src={game.image} alt={game.name} />
                </div>
            </div>
            <div className="order-none grow shrink text-text">
                <p>Today&apos;s map, rules and special cells will appear here.</p>
            </div>
        </div>
    </Modal>
);

export default DetailsModal;
