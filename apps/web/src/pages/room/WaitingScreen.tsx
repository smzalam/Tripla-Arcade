import type { RoomView } from '@tripla/protocol';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import IMAGES from '../../assets/images/images';
import { useRoom } from '../../context/RoomContext';
import RoomSettingsPanel from './RoomSettingsPanel';

/** Shown after creating a room, until an opponent joins with the code. */
const WaitingScreen = ({ room }: { room: RoomView }) => {
    const { leaveRoom } = useRoom();
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!copied) return;
        const id = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(id);
    }, [copied]);

    const copyCode = async () => {
        try {
            await navigator.clipboard.writeText(room.code);
            setCopied(true);
        } catch {
            // Clipboard can be blocked (e.g. not https); the code is on screen to copy by hand.
        }
    };

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1 }}
            className="bg-secondary rounded-lg flex flex-col justify-around items-center w-full h-full"
        >
            <motion.div
                initial={{ opacity: 0, x: '-100%' }}
                animate={{ opacity: 1, x: '0%' }}
                transition={{
                    delay: 0.5,
                    duration: 0.5,
                    type: 'spring',
                    bounce: 0.45,
                    stiffness: 50,
                }}
                className="bg-accent text-primary max-w-full px-6 sm:px-10 py-6 sm:py-8 rounded-lg place-self-center flex flex-row flex-wrap gap-4 sm:gap-10 justify-center items-center"
            >
                <div className="text-4xl rounded-lg">Room Code:</div>
                <div className="text-5xl font-bold tracking-widest" aria-live="polite">
                    {room.code}
                </div>
                <button
                    onClick={copyCode}
                    className="bg-primary text-text rounded-md px-4 py-2 text-xl hover:opacity-80"
                >
                    {copied ? 'Copied!' : 'Copy'}
                </button>
            </motion.div>
            <RoomSettingsPanel room={room} />
            <motion.div
                initial={{ opacity: 0, y: '100%' }}
                animate={{ opacity: 1, y: '0%' }}
                transition={{ delay: 0.5, duration: 0.5 }}
                className="text-background text-center"
            >
                <p className="text-4xl sm:text-6xl">Waiting for an opponent to join...</p>
                <p className="text-2xl mt-4">
                    Send them the room code. They choose Join! and enter it.
                </p>
            </motion.div>
            <motion.button
                initial={{ opacity: 0, y: '100%' }}
                animate={{ opacity: 1, y: '0%' }}
                transition={{ delay: 0.5, duration: 0.5 }}
                className="hover:bg-primary active:bg-black px-8 py-2 rounded-lg flex flex-row justify-center place-items-center gap-4 text-primary hover:text-text font-bold text-3xl"
                onClick={() => void leaveRoom()}
            >
                <img
                    src={IMAGES.backIcon}
                    alt=""
                    className="max-w-iconSize grid justify-self-center place-self-center"
                />
                Exit
            </motion.button>
        </motion.div>
    );
};

export default WaitingScreen;
