import { GAME_TYPES, type GameType } from '@tripla/engine';
import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import Carousel from '../components/Slider/Carousel';
import SliderItem from '../components/Slider/SliderItem';
import { useRoom } from '../context/RoomContext';
import { errorMessage } from '../lib/errors';
import JoinGame from './JoinGame';

/** Pick a game to host, or switch to entering a friend's room code. */
function ChooseGame() {
    const { createRoom } = useRoom();
    const [mode, setMode] = useState<'choose' | 'join'>('choose');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const play = async (gameType: GameType) => {
        setBusy(true);
        setError(null);
        const result = await createRoom(gameType);
        setBusy(false);
        // On success the room screen takes over (see Dashboard).
        if (!result.ok) setError(errorMessage(result.error));
    };

    return (
        <motion.div
            initial={{ x: '100vw' }}
            animate={{ x: 0 }}
            exit={{ y: '-100vh' }}
            transition={{ duration: 0.5, ease: 'easeOut', type: 'spring', stiffness: 45 }}
            className="grid overflow-hidden"
        >
            {error && (
                <p role="alert" className="absolute top-4 left-1/3 text-xl text-red-300">
                    {error}
                </p>
            )}
            <AnimatePresence mode="wait">
                {mode === 'choose' && (
                    <Carousel key="carousel">
                        {GAME_TYPES.map((gameType) => (
                            <SliderItem
                                key={gameType}
                                gameType={gameType}
                                onPlay={(type) => void play(type)}
                                onJoin={() => setMode('join')}
                                busy={busy}
                            />
                        ))}
                    </Carousel>
                )}
                {mode === 'join' && <JoinGame key="joinGame" onBack={() => setMode('choose')} />}
            </AnimatePresence>
        </motion.div>
    );
}

export default ChooseGame;
