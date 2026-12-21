import { motion } from 'framer-motion';
import { type FormEvent, useState } from 'react';
import IMAGES from '../assets/images/images';
import { useRoom } from '../context/RoomContext';
import { errorMessage } from '../lib/errors';

/** Enter a friend's room code to join their game. */
function JoinGame({ onBack }: { onBack: () => void }) {
    const { joinRoom } = useRoom();
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (!code.trim()) return;
        setBusy(true);
        setError(null);
        const result = await joinRoom(code);
        setBusy(false);
        // On success the room screen takes over; nothing else to do here.
        if (!result.ok) setError(errorMessage(result.error));
    };

    return (
        <motion.div
            layout
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            className="flex flex-col justify-center bg-secondary rounded-lg items-center gap-8"
        >
            <div className="overflow-hidden">
                <motion.h4
                    initial={{ y: '100%' }}
                    animate={{ y: '0%' }}
                    transition={{ delay: 0.5, duration: 0.5 }}
                    className="place-self-center text-3xl text-primary font-bold"
                >
                    Enter the room code of the game you want to join!
                </motion.h4>
            </div>
            <form
                onSubmit={(event) => void submit(event)}
                className="place-self-center flex flex-row w-full justify-center items-center gap-10"
            >
                <motion.input
                    initial={{ opacity: 0, y: '100%' }}
                    animate={{ opacity: 1, y: '0%' }}
                    transition={{ delay: 0.5, duration: 0.5 }}
                    placeholder="Room code..."
                    aria-label="Room code"
                    value={code}
                    maxLength={8}
                    autoFocus
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(event) => setCode(event.target.value.toUpperCase())}
                    className="bg-white rounded-lg p-3 w-1/2 text-3xl tracking-widest text-black"
                />
                <motion.button
                    type="submit"
                    initial={{ opacity: 0, y: '100%' }}
                    animate={{ opacity: 1, y: '0%' }}
                    transition={{ delay: 0.5, duration: 0.5 }}
                    disabled={busy || !code.trim()}
                    className="bg-yellow-500 hover:bg-primary hover:text-text active:bg-black active:text-text disabled:opacity-50 rounded-lg w-1/4 py-3 text-2xl"
                >
                    {busy ? 'Joining...' : 'Join Game'}
                </motion.button>
            </form>
            {error && (
                <p role="alert" className="text-xl text-red-200">
                    {error}
                </p>
            )}
            <motion.button
                initial={{ opacity: 0, y: '100%' }}
                animate={{ opacity: 1, y: '0%' }}
                transition={{ delay: 0.5, duration: 0.5 }}
                className="hover:bg-primary active:bg-black w-1/4 rounded-lg flex flex-row justify-center place-items-center gap-4 text-primary hover:text-text font-bold text-3xl"
                onClick={onBack}
            >
                <img
                    src={IMAGES.backIcon}
                    alt=""
                    className="max-w-iconSize grid justify-self-center place-self-center"
                />
                Back
            </motion.button>
        </motion.div>
    );
}

export default JoinGame;
