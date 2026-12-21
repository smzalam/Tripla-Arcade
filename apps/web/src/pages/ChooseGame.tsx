import { GAME_TYPES, type GameType } from '@tripla/engine';
import { type DailyResponse, MAX_ATTEMPTS } from '@tripla/protocol';
import classNames from 'classnames';
import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { PuzzlePreview, PuzzleRules } from '../components/Daily/PuzzleInfo';
import StatsPanel from '../components/Daily/StatsPanel';
import Modal from '../components/Modal';
import { useDaily } from '../context/DailyContext';
import { useNavigation } from '../context/NavigationContext';
import { useRoom } from '../context/RoomContext';
import { useNow } from '../hooks/useNow';
import { errorMessage } from '../lib/errors';
import { GAME_INFO } from '../lib/games';
import { formatDuration, formatPuzzleDate, msUntilLocalMidnight } from '../lib/time';
import JoinGame from './JoinGame';

const BUTTON =
    'rounded-lg px-6 py-3 text-xl font-bold disabled:cursor-wait disabled:opacity-60 transition-transform hover:scale-105';

/** Today's puzzle first; then practice games (any game, standard rules, never counts); then past days. */
function ChooseGame() {
    const { createRoom } = useRoom();
    const { daily, error: loadError } = useDaily();
    const [mode, setMode] = useState<'choose' | 'join'>('choose');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const play = async (request: Parameters<typeof createRoom>[0]) => {
        setBusy(true);
        setError(null);
        const result = await createRoom(request);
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
            className="h-screen overflow-y-auto px-4 py-6 max-md:pb-28 sm:px-8 text-text"
        >
            {error && (
                <p role="alert" className="mb-4 rounded-lg bg-red-900/60 px-4 py-2 text-xl">
                    {error}
                </p>
            )}
            <AnimatePresence mode="wait">
                {mode === 'join' ? (
                    <JoinGame key="joinGame" onBack={() => setMode('choose')} />
                ) : (
                    <motion.div
                        key="choose"
                        exit={{ opacity: 0 }}
                        className="flex flex-col gap-10 max-w-5xl"
                    >
                        {daily ? (
                            <Today
                                daily={daily}
                                busy={busy}
                                onPlay={() => void play({ mode: 'daily' })}
                                onJoin={() => setMode('join')}
                            />
                        ) : (
                            <p className="text-2xl" aria-live="polite">
                                {loadError ?? "Loading today's puzzle..."}
                            </p>
                        )}
                        <Practice
                            busy={busy}
                            onPlay={(gameType) => void play({ mode: 'practice', gameType })}
                        />
                        {daily && <History daily={daily} />}
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
}

function Today({
    daily,
    busy,
    onPlay,
    onJoin,
}: {
    daily: DailyResponse;
    busy: boolean;
    onPlay: () => void;
    onJoin: () => void;
}) {
    const { setIsActive } = useNavigation();
    const [details, setDetails] = useState(false);
    const [stats, setStats] = useState(false);
    const { puzzle, progress, dayOver } = daily;
    const game = GAME_INFO[puzzle.game.gameType];
    const now = useNow(dayOver);

    return (
        <section
            aria-labelledby="today-heading"
            className="rounded-2xl bg-gradient-to-r from-primary to-secondary p-5 sm:p-8"
        >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="today-heading" className="text-2xl sm:text-3xl font-bold">
                    Tripla #{puzzle.number} · {formatPuzzleDate(puzzle.date)}
                </h2>
                <span className="text-xl" title="Days in a row with a win">
                    🔥 {daily.stats.currentStreak} day streak
                </span>
            </div>

            <div className="mt-4 flex flex-col sm:flex-row gap-6">
                <img
                    src={game.image}
                    alt=""
                    className="h-28 w-28 sm:h-36 sm:w-36 rounded-xl bg-black/20 object-contain p-2"
                />
                <div className="flex flex-col gap-2">
                    <h3 className="text-4xl font-bold">{game.name}</h3>
                    <p className="text-xl">
                        {puzzle.game.gameType === 'quill-thrill' ? 'Passage' : 'Map'}:{' '}
                        <strong>{puzzle.name}</strong>
                    </p>
                    <p className="text-xl">{puzzle.rules}</p>
                    <Attempts used={progress.attemptsUsed} won={progress.wonAtAttempt} />
                </div>
            </div>

            {dayOver ? (
                <div className="mt-6 rounded-xl bg-black/30 p-4 text-xl" aria-live="polite">
                    {progress.wonAtAttempt !== null ? (
                        <p>
                            🎉 You won today&apos;s puzzle on attempt {progress.wonAtAttempt}
                            {progress.winMs !== null && <> in {formatDuration(progress.winMs)}</>}.
                        </p>
                    ) : (
                        <p>
                            You&apos;ve used all {MAX_ATTEMPTS} attempts today. Your streak starts
                            again tomorrow.
                        </p>
                    )}
                    <p className="mt-1">
                        Next puzzle in {formatDuration(msUntilLocalMidnight(now))}. You can still
                        practise below.
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                        <button
                            className={classNames(BUTTON, 'bg-accent text-black')}
                            onClick={() => setStats(true)}
                        >
                            Stats
                        </button>
                        <button
                            className={classNames(BUTTON, 'bg-background')}
                            onClick={() => setIsActive('/leaderboard')}
                        >
                            Leaderboard
                        </button>
                    </div>
                </div>
            ) : (
                <div className="mt-6 flex flex-wrap gap-3">
                    <button
                        className={classNames(BUTTON, 'bg-accent text-black')}
                        onClick={onPlay}
                        disabled={busy}
                    >
                        Play today&apos;s puzzle
                    </button>
                    <button
                        className={classNames(BUTTON, 'bg-background')}
                        onClick={onJoin}
                        disabled={busy}
                    >
                        Join a friend
                    </button>
                    <button
                        className={classNames(BUTTON, 'bg-background')}
                        onClick={() => setDetails(true)}
                    >
                        Details
                    </button>
                </div>
            )}

            <Modal openModal={details} closeModal={() => setDetails(false)}>
                <div className="flex flex-col gap-4 p-6 sm:p-10">
                    <h3 className="text-3xl font-bold text-text">
                        {game.name}: {puzzle.name}
                    </h3>
                    <PuzzlePreview puzzle={puzzle} />
                    <PuzzleRules puzzle={puzzle} />
                </div>
            </Modal>
            <Modal openModal={stats} closeModal={() => setStats(false)}>
                <div className="flex flex-col gap-4 p-6 sm:p-10 grow">
                    <h3 className="text-3xl font-bold text-text">Your stats</h3>
                    <StatsPanel stats={daily.stats} highlight={progress.wonAtAttempt} />
                </div>
            </Modal>
        </section>
    );
}

/** ●●○○○, with words for screen readers. */
function Attempts({ used, won }: { used: number; won: number | null }) {
    const label =
        won !== null
            ? `Won on attempt ${won}`
            : used === 0
              ? `${MAX_ATTEMPTS} attempts today`
              : `${used} of ${MAX_ATTEMPTS} attempts used`;
    return (
        <div className="flex items-center gap-3">
            <div className="flex gap-1.5" aria-hidden>
                {Array.from({ length: MAX_ATTEMPTS }, (_, i) => (
                    <span
                        key={i}
                        className={classNames('h-4 w-4 rounded-full border-2', {
                            'bg-accent border-accent': won === i + 1,
                            'bg-text border-text': i < used && won !== i + 1,
                            'border-text': i >= used,
                        })}
                    />
                ))}
            </div>
            <span className="text-lg">{label}</span>
        </div>
    );
}

function Practice({ busy, onPlay }: { busy: boolean; onPlay: (gameType: GameType) => void }) {
    return (
        <section aria-labelledby="practice-heading">
            <h2 id="practice-heading" className="text-3xl font-bold">
                Practice
            </h2>
            <p className="text-lg opacity-80">
                Any game, classic rules, with a friend. These never count towards your day.
            </p>
            <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {GAME_TYPES.map((gameType) => {
                    const game = GAME_INFO[gameType];
                    return (
                        <li
                            key={gameType}
                            className="flex flex-col gap-3 rounded-xl bg-secondary/70 p-4"
                        >
                            <div className="flex items-center gap-3">
                                <img
                                    src={game.image}
                                    alt=""
                                    className="h-14 w-14 rounded-lg bg-black/20 object-contain p-1"
                                />
                                <h3 className="text-2xl font-bold">{game.name}</h3>
                            </div>
                            <p className="grow">{game.tagline}</p>
                            <button
                                className={classNames(
                                    BUTTON,
                                    'self-start border-2 border-accent bg-transparent text-lg py-2 hover:bg-accent hover:text-black',
                                )}
                                onClick={() => onPlay(gameType)}
                                disabled={busy}
                                aria-label={`Practise ${game.name}`}
                            >
                                Practise
                            </button>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

function History({ daily }: { daily: DailyResponse }) {
    if (daily.history.length === 0) return null;
    return (
        <section aria-labelledby="history-heading">
            <h2 id="history-heading" className="text-3xl font-bold">
                Previous days
            </h2>
            <ul className="mt-3 flex flex-col divide-y divide-text/20">
                {daily.history.map((day) => {
                    const p = day.progress;
                    const result =
                        p === null
                            ? 'Not played'
                            : p.wonAtAttempt !== null
                              ? `Won on attempt ${p.wonAtAttempt}${p.winMs !== null ? ` (${formatDuration(p.winMs)})` : ''}`
                              : `Not won (${p.attemptsUsed} of ${MAX_ATTEMPTS} attempts)`;
                    return (
                        <li
                            key={day.date}
                            className="flex flex-wrap justify-between gap-2 py-2 text-lg"
                        >
                            <span>
                                #{day.number} · {formatPuzzleDate(day.date)} ·{' '}
                                {GAME_INFO[day.gameType].name}, {day.name}
                            </span>
                            <span
                                className={classNames({
                                    'text-accent': p?.wonAtAttempt != null,
                                    'opacity-70': p === null,
                                })}
                            >
                                {result}
                            </span>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

export default ChooseGame;
