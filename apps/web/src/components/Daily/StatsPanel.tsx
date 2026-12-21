import { MAX_ATTEMPTS, type PlayerStats } from '@tripla/protocol';

interface StatsPanelProps {
    stats: PlayerStats;
    /** Today's winning attempt (1–5), highlighted in the chart. */
    highlight?: number | null;
}

/** Wordle-style stats: four tiles, then how many days were won on each attempt. */
function StatsPanel({ stats, highlight = null }: StatsPanelProps) {
    const winPercent =
        stats.daysPlayed === 0 ? 0 : Math.round((stats.daysWon / stats.daysPlayed) * 100);
    const tiles = [
        { label: 'Played', value: stats.daysPlayed },
        { label: 'Win %', value: winPercent },
        { label: 'Current streak', value: stats.currentStreak },
        { label: 'Best streak', value: stats.bestStreak },
    ];
    const most = Math.max(1, ...stats.wonOnAttempt);

    return (
        <div className="flex flex-col gap-6 text-text">
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {tiles.map((t) => (
                    <div key={t.label} className="rounded-lg bg-black/25 px-3 py-2 text-center">
                        <dd className="text-3xl font-bold">{t.value}</dd>
                        <dt className="text-sm opacity-80">{t.label}</dt>
                    </div>
                ))}
            </dl>

            <figure className="flex flex-col gap-2">
                <figcaption className="text-lg font-bold">Won on attempt</figcaption>
                <div aria-hidden className="flex flex-col gap-1.5">
                    {stats.wonOnAttempt.slice(0, MAX_ATTEMPTS).map((days, i) => {
                        const attempt = i + 1;
                        const width = days === 0 ? 0 : Math.max(4, (days / most) * 100);
                        const isToday = attempt === highlight;
                        return (
                            <div
                                key={attempt}
                                className="group flex items-center gap-2"
                                title={`Attempt ${attempt}: ${days} ${days === 1 ? 'day' : 'days'}`}
                            >
                                <span className="w-4 text-right tabular-nums">{attempt}</span>
                                <div className="flex flex-1 items-center gap-2">
                                    <div
                                        className={`h-5 rounded-r ${isToday ? 'bg-accent' : 'bg-[#a78bfa]/70'} group-hover:brightness-125`}
                                        style={{ width: `${width}%` }}
                                    />
                                    <span className="tabular-nums text-sm">{days}</span>
                                </div>
                            </div>
                        );
                    })}
                </div>
                {/* The same numbers as a table, for screen readers. */}
                <table className="sr-only">
                    <caption>Days won on each attempt</caption>
                    <thead>
                        <tr>
                            <th>Attempt</th>
                            <th>Days won</th>
                        </tr>
                    </thead>
                    <tbody>
                        {stats.wonOnAttempt.map((days, i) => (
                            <tr key={i}>
                                <td>{i + 1}</td>
                                <td>{days}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </figure>
        </div>
    );
}

export default StatsPanel;
