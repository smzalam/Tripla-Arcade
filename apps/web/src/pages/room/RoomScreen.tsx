import { AnimatePresence, motion } from 'framer-motion';
import { useRoom } from '../../context/RoomContext';
import GameScreen from './GameScreen';
import WaitingScreen from './WaitingScreen';

/** Everything shown while the player is in a room: waiting for an opponent, then the game. */
function RoomScreen() {
    const { room } = useRoom();
    if (!room) return null;

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.5 } }}
            transition={{ duration: 0.5 }}
            className="bg-secondary text-text h-screen"
        >
            <AnimatePresence mode="wait">
                {room.status === 'waiting' ? (
                    <WaitingScreen key="waiting" room={room} />
                ) : (
                    <GameScreen key="game" room={room} />
                )}
            </AnimatePresence>
        </motion.div>
    );
}

export default RoomScreen;
