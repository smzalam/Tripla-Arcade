import { useRoom } from '../context/RoomContext';

/**
 * Messages that must be seen wherever the player is: "can't reach the server",
 * or a one-off notice such as "your room was closed".
 */
function StatusBanner() {
    const { connection, notice, dismissNotice, room } = useRoom();
    // Inside a room the game screen shows its own "reconnecting" line.
    const offline = connection === 'disconnected' && !room;

    if (!offline && !notice) return null;

    return (
        <div
            role="status"
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-4 rounded-lg bg-accent px-6 py-3 text-xl text-black shadow-lg"
        >
            <span>{offline ? "Can't reach the game server. Retrying..." : notice}</span>
            {!offline && (
                <button onClick={dismissNotice} aria-label="Dismiss" className="font-bold">
                    ✕
                </button>
            )}
        </div>
    );
}

export default StatusBanner;
