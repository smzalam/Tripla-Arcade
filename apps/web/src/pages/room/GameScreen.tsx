import { type Coord, type CoordKey, getGame, sabotageTargets, toKey } from '@tripla/engine';
import type { PlayerView, RoomView } from '@tripla/protocol';
import classNames from 'classnames';
import { motion } from 'framer-motion';
import { useCallback, useMemo, useState } from 'react';
import ExitButton from '../../components/Games/Buttons/ExitButton';
import Modal from '../../components/Modal';
import { useRoom } from '../../context/RoomContext';
import GameView from '../../games/GameView';
import { useNow } from '../../hooks/useNow';
import { serverNow } from '../../lib/clock';
import { errorMessage } from '../../lib/errors';
import { GAME_INFO } from '../../lib/games';
import { DailyOutcome, ModeBanner, PowerUpBar, SpecialsLegend, TurnTimer } from './GameExtras';

/** The game in progress or just finished: players, status, board, leave and rematch. */
function GameScreen({ room }: { room: RoomView }) {
    const { user, connection, move, rematch, leaveRoom, activatePowerUp } = useRoom();
    const [error, setError] = useState<string | null>(null);
    const [confirmLeave, setConfirmLeave] = useState(false);
    /** Aiming a Sabotage: the cells it can hit. */
    const [aiming, setAiming] = useState(false);

    const info = GAME_INFO[room.gameType];
    const game = room.game;
    const me = room.players.find((p) => p.userId === user?.userId);
    const opponent = room.players.find((p) => p.userId !== user?.userId);

    const opponentAway =
        opponent !== undefined && !opponent.connected && opponent.reconnectBy !== null;
    const now = useNow(opponentAway);

    const play = useCallback(
        async (gameMove: unknown): Promise<string | null> => {
            setError(null);
            const result = await move(gameMove);
            const message = result.ok ? null : errorMessage(result.error);
            setError(message);
            return message;
        },
        [move],
    );

    const firePowerUp = useCallback(
        async (target: Coord | null) => {
            setError(null);
            setAiming(false);
            const result = await activatePowerUp(target);
            if (!result.ok) setError(errorMessage(result.error));
        },
        [activatePowerUp],
    );

    const targeting = useMemo(() => {
        if (!aiming || !game || !me || game.turn !== me.seat) return null;
        const cells: ReadonlySet<CoordKey> = new Set(sabotageTargets(game, me.seat).map(toKey));
        return { cells, pick: (at: Coord) => void firePowerUp(at) };
    }, [aiming, game, me, firePowerUp]);

    if (!game || !me) return null;
    const realTime = getGame(room.gameType).realTime === true;

    const askRematch = async () => {
        setError(null);
        const result = await rematch();
        if (!result.ok) setError(errorMessage(result.error));
    };

    const leave = () => {
        if (room.status === 'playing') setConfirmLeave(true);
        else void leaveRoom();
    };

    const opponentName = opponent?.nickname ?? 'Your opponent';
    const status = statusText(room, me, opponentName, realTime);
    const reconnectBy = opponent?.reconnectBy;
    const secondsLeft = reconnectBy ? Math.max(0, Math.ceil((reconnectBy - now) / 1000)) : 0;

    return (
        <motion.div
            key="game"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="bg-stone-700 h-full overflow-y-auto text-text"
        >
            <div className="flex flex-col items-center min-h-full gap-4 sm:gap-6 py-6 px-2">
                <motion.div
                    initial={{ x: '-100vw' }}
                    animate={{ x: '0%' }}
                    transition={{
                        delay: 1,
                        duration: 1,
                        type: 'spring',
                        stiffness: 80,
                        bounce: 0.6,
                    }}
                    className="flex flex-row justify-center"
                >
                    <ExitButton onClick={leave} />
                </motion.div>

                <ModeBanner room={room} me={me} />

                {/* Who's playing, with the player whose turn it is highlighted. */}
                <div className="flex flex-row flex-wrap justify-center gap-2 sm:gap-8 text-lg sm:text-2xl">
                    {[me, opponent].map((player) =>
                        player ? (
                            <div
                                key={player.userId}
                                className={classNames('rounded-lg px-4 py-2 border-2', {
                                    'border-accent':
                                        !realTime &&
                                        room.status === 'playing' &&
                                        game.turn === player.seat,
                                    'border-transparent':
                                        realTime ||
                                        !(room.status === 'playing' && game.turn === player.seat),
                                    'opacity-50': !player.connected,
                                })}
                            >
                                <span className="font-bold">{info.pieces[player.seat]}</span>{' '}
                                {player.nickname}
                                {player === me && <span className="text-accent"> (you)</span>}
                            </div>
                        ) : null,
                    )}
                </div>

                <div className="text-2xl sm:text-3xl font-bold text-center" aria-live="polite">
                    {status}
                </div>

                <TurnTimer room={room} players={room.players} />

                {connection !== 'connected' && (
                    <div className="text-xl text-accent">Connection lost: reconnecting...</div>
                )}
                {opponentAway && room.status === 'playing' && (
                    <div className="text-xl text-accent">
                        {opponentName} lost connection. Waiting {secondsLeft}s for them to come
                        back...
                    </div>
                )}

                <motion.div
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.5, duration: 0.5 }}
                    className="flex flex-col place-self-center"
                >
                    <GameView
                        state={game}
                        seat={me.seat}
                        me={me}
                        opponent={opponent}
                        connected={connection === 'connected' && room.status === 'playing'}
                        serverNow={serverNow}
                        onMove={play}
                        targeting={targeting}
                    />
                </motion.div>

                {room.status === 'playing' && (
                    <PowerUpBar
                        game={game}
                        seat={me.seat}
                        aiming={targeting !== null}
                        onUse={() => void firePowerUp(null)}
                        onAim={() => setAiming(true)}
                        onCancel={() => setAiming(false)}
                    />
                )}
                <SpecialsLegend game={game} />
                <DailyOutcome room={room} me={me} />

                {error && <div className="text-xl text-red-300">{error}</div>}

                {room.status === 'finished' && (
                    <motion.div
                        initial={{ x: '100vw' }}
                        animate={{ x: '0%' }}
                        transition={{ duration: 1, type: 'spring', stiffness: 80, bounce: 0.6 }}
                    >
                        <RematchControls
                            me={me}
                            opponent={opponent}
                            onRematch={() => void askRematch()}
                        />
                    </motion.div>
                )}
            </div>

            <Modal openModal={confirmLeave} closeModal={() => setConfirmLeave(false)}>
                <div className="p-10 text-text flex flex-col gap-6">
                    <p className="text-2xl">
                        Leave now? The game is still going, so you&apos;ll forfeit it.
                    </p>
                    <div className="flex gap-4">
                        <button
                            className="bg-accent text-black rounded-md px-6 py-2 text-xl"
                            onClick={() => {
                                setConfirmLeave(false);
                                void leaveRoom();
                            }}
                        >
                            Leave and forfeit
                        </button>
                        <button
                            className="bg-secondary rounded-md px-6 py-2 text-xl"
                            onClick={() => setConfirmLeave(false)}
                        >
                            Keep playing
                        </button>
                    </div>
                </div>
            </Modal>
        </motion.div>
    );
}

function RematchControls({
    me,
    opponent,
    onRematch,
}: {
    me: PlayerView;
    opponent: PlayerView | undefined;
    onRematch: () => void;
}) {
    if (!opponent)
        return <p className="text-2xl">Your opponent has left. Leave to start a new game.</p>;
    if (me.wantsRematch)
        return <p className="text-2xl">Waiting for {opponent.nickname} to accept the rematch...</p>;
    return (
        <button
            onClick={onRematch}
            className="bg-accent text-black rounded-lg px-8 py-3 text-3xl hover:scale-105 transition-transform"
        >
            {opponent.wantsRematch ? `${opponent.nickname} wants a rematch: accept!` : 'Rematch'}
        </button>
    );
}

/** The one-line summary above the board. */
function statusText(
    room: RoomView,
    me: PlayerView,
    opponentName: string,
    realTime: boolean,
): string {
    const result = room.game?.result;
    if (!result) return '';
    if (result.status === 'playing' && realTime) return 'Race!';
    if (result.status === 'playing')
        return room.game?.turn === me.seat ? 'Your turn' : `${opponentName}'s turn`;
    if (result.status === 'draw') return "It's a draw!";
    if (result.winner === me.seat) {
        return room.forfeitedBy !== null ? 'Your opponent left the game, so you win!' : 'You won!';
    }
    return `${opponentName} won.`;
}

export default GameScreen;
