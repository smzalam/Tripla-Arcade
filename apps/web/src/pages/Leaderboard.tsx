import { addDays } from '@tripla/engine';
import type { LeaderboardResponse } from '@tripla/protocol';
import classNames from 'classnames';
import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { useDaily } from '../context/DailyContext';
import { useRoom } from '../context/RoomContext';
import { getApi } from '../lib/api';
import { errorMessage } from '../lib/errors';
import { GAME_INFO } from '../lib/games';
import { formatDuration, formatPuzzleDate, localTimeZone } from '../lib/time';

const PAGE = 50;

/** A day's winners, fastest first (time from your first daily game to your winning one). */
function Leaderboard() {
    const { user } = useRoom();
    const { daily } = useDaily();
    const today = daily?.puzzle.date ?? null;
    const [date, setDate] = useState<string | null>(null);
    const [offset, setOffset] = useState(0);
    const [board, setBoard] = useState<LeaderboardResponse | null>(null);
    const [error, setError] = useState<string | null>(null);
    const shown = date ?? today;

    useEffect(() => {
        if (!shown) return;
        let cancelled = false;
        void getApi<LeaderboardResponse>(
            `/leaderboard?date=${shown}&offset=${offset}&tz=${encodeURIComponent(localTimeZone())}`,
        ).then((result) => {
            if (cancelled) return;
            if (result.ok) {
                setBoard(result.data);
                setError(null);
            } else {
                setError(errorMessage(result.error));
            }
        });
        return () => {
            cancelled = true;
        };
    }, [shown, offset]);

    const go = (days: number) => {
        if (!shown) return;
        setDate(addDays(shown, days));
        setOffset(0);
    };
    const meInPage = board?.entries.some((e) => e.userId === user?.userId) ?? false;
    const rows = board ? [...board.entries, ...(board.me && !meInPage ? [board.me] : [])] : [];

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="h-screen overflow-y-auto px-4 py-6 max-md:pb-28 sm:px-8 text-text"
        >
            <div className="flex max-w-3xl flex-col gap-4">
                <h2 className="text-4xl font-bold">Leaderboard</h2>
                <p className="text-lg opacity-80">
                    Ranked by time to solve: from the start of your first daily game that day to the
                    end of your winning one, so losses on the way count. Only daily games count.
                </p>
                <div className="flex items-center gap-3 text-xl">
                    <button
                        className="rounded-md bg-secondary px-3 py-1"
                        onClick={() => go(-1)}
                        aria-label="Previous day"
                    >
                        ←
                    </button>
                    <span aria-live="polite">
                        {board
                            ? `#${board.number} · ${formatPuzzleDate(board.date)} · ${GAME_INFO[board.gameType].name}`
                            : 'Loading...'}
                    </span>
                    <button
                        className="rounded-md bg-secondary px-3 py-1 disabled:opacity-30"
                        onClick={() => go(1)}
                        disabled={!shown || !today || shown >= today}
                        aria-label="Next day"
                    >
                        →
                    </button>
                </div>
                {board && (
                    <p className="text-base opacity-80">
                        {board.final
                            ? 'Final: this day is over everywhere.'
                            : 'Live: players in other time zones can still finish this day.'}{' '}
                        {board.total} {board.total === 1 ? 'winner' : 'winners'}.
                    </p>
                )}
                {error && <p role="alert">{error}</p>}

                {board && rows.length === 0 && (
                    <p className="text-xl">Nobody has won this day yet.</p>
                )}
                {rows.length > 0 && (
                    <table className="w-full text-left text-lg">
                        <thead>
                            <tr className="border-b border-text/30">
                                <th className="py-2 pr-4">Rank</th>
                                <th className="py-2 pr-4">Player</th>
                                <th className="py-2 pr-4">Attempt</th>
                                <th className="py-2">Time</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map((e) => (
                                <tr
                                    key={e.userId}
                                    className={classNames('border-b border-text/10 tabular-nums', {
                                        'bg-accent/20 font-bold': e.userId === user?.userId,
                                    })}
                                >
                                    <td className="py-2 pr-4">{e.rank}</td>
                                    <td className="py-2 pr-4">
                                        {e.nickname}
                                        {e.userId === user?.userId && ' (you)'}
                                    </td>
                                    <td className="py-2 pr-4">{e.wonAtAttempt}</td>
                                    <td className="py-2">{formatDuration(e.winMs)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
                {board && board.total > PAGE && (
                    <div className="flex gap-3">
                        <button
                            className="rounded-md bg-secondary px-3 py-1 disabled:opacity-30"
                            disabled={offset === 0}
                            onClick={() => setOffset(Math.max(0, offset - PAGE))}
                        >
                            Previous {PAGE}
                        </button>
                        <button
                            className="rounded-md bg-secondary px-3 py-1 disabled:opacity-30"
                            disabled={offset + PAGE >= board.total}
                            onClick={() => setOffset(offset + PAGE)}
                        >
                            Next {PAGE}
                        </button>
                    </div>
                )}
            </div>
        </motion.div>
    );
}

export default Leaderboard;
