import { practiceMaps } from '@tripla/engine';
import {
    type RoomSettings,
    type RoomView,
    TURN_TIMER_CHOICES,
    type TurnSeconds,
} from '@tripla/protocol';
import { useState } from 'react';
import { useRoom } from '../../context/RoomContext';
import { errorMessage } from '../../lib/errors';
import { GAME_INFO } from '../../lib/games';

/** What this room plays, and the host's settings (locked once an opponent joins). */
function RoomSettingsPanel({ room }: { room: RoomView }) {
    const { updateSettings } = useRoom();
    const [error, setError] = useState<string | null>(null);
    const maps = room.mode === 'practice' ? practiceMaps(room.gameType) : [];
    const realTime = room.gameType === 'quill-thrill';

    const change = async (settings: RoomSettings) => {
        setError(null);
        const result = await updateSettings(settings);
        if (!result.ok) setError(errorMessage(result.error));
    };

    return (
        <div className="flex flex-col items-center gap-3 text-primary">
            <p className="text-3xl font-bold">
                {room.mode === 'daily' && room.daily
                    ? `Today's puzzle (#${room.daily.number}): ${GAME_INFO[room.gameType].name}`
                    : `Practice: ${GAME_INFO[room.gameType].name}`}
            </p>
            <div className="flex flex-wrap justify-center gap-6 text-xl">
                {!realTime && (
                    <label className="flex items-center gap-2">
                        Turn timer
                        <select
                            className="rounded-md bg-primary px-3 py-1 text-text"
                            value={String(room.settings.turnSeconds)}
                            onChange={(e) =>
                                void change({
                                    ...room.settings,
                                    turnSeconds: (e.target.value === 'null'
                                        ? null
                                        : Number(e.target.value)) as TurnSeconds,
                                })
                            }
                        >
                            {TURN_TIMER_CHOICES.map((s) => (
                                <option key={String(s)} value={String(s)}>
                                    {s === null ? 'Off' : `${s} seconds`}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                {maps.length > 0 && (
                    <label className="flex items-center gap-2">
                        Map
                        <select
                            className="rounded-md bg-primary px-3 py-1 text-text"
                            value={room.settings.mapId ?? ''}
                            onChange={(e) =>
                                void change({ ...room.settings, mapId: e.target.value || null })
                            }
                        >
                            {maps.map((m, i) => (
                                <option key={m.id} value={i === 0 ? '' : m.id}>
                                    {m.name}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
            </div>
            {!realTime && (
                <p className="text-base">
                    With a timer, a random move is made for you when time runs out; 3 in a row and
                    you forfeit.
                </p>
            )}
            {error && <p className="text-red-700">{error}</p>}
        </div>
    );
}

export default RoomSettingsPanel;
