import { GAME_TYPES, POWER_UPS, SPECIALS } from '@tripla/engine';
import { MAX_ATTEMPTS, MAX_TIMEOUTS_IN_A_ROW } from '@tripla/protocol';
import { motion } from 'framer-motion';
import { GAME_INFO } from '../lib/games';
import { specialIcon } from '../lib/specials';

/** How Tripla works: the daily puzzle, each game, maps, special cells, power-ups and the leaderboard. */
const Guide = () => (
    <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="h-screen overflow-y-auto px-4 py-6 max-md:pb-28 sm:px-8 text-text"
    >
        <article className="flex max-w-3xl flex-col gap-8 text-lg leading-relaxed">
            <section>
                <h2 className="text-4xl font-bold">How Tripla works</h2>
                <p className="mt-2">
                    Every day there&apos;s one puzzle: a two-player game with its own map, win rule,
                    special cells and power-up. Everyone gets the same puzzle, and a new one arrives
                    at your local midnight. Play it live against a friend: make a room, send them
                    the code.
                </p>
                <ul className="mt-2 list-disc pl-6">
                    <li>
                        You get <strong>{MAX_ATTEMPTS} attempts</strong> a day. A loss, draw or
                        forfeit uses one; <strong>a win ends your day</strong>.
                    </li>
                    <li>
                        A game counts only if <strong>both</strong> players still have attempts left
                        and are on the same puzzle day. Otherwise it&apos;s played with classic
                        rules and doesn&apos;t count.
                    </li>
                    <li>
                        Your streak is how many days in a row you&apos;ve won. Missing a day, or
                        running out of attempts, resets it.
                    </li>
                    <li>
                        No sign-up needed: guests keep their streak and stats in their browser. An
                        account lets you use other devices.
                    </li>
                    <li>
                        Practice rooms let you play any game, any time, with classic rules (or one
                        of the daily maps). They never count.
                    </li>
                </ul>
            </section>

            <section>
                <h2 className="text-3xl font-bold">The games</h2>
                {GAME_TYPES.map((type) => {
                    const game = GAME_INFO[type];
                    return (
                        <div key={type} className="mt-4">
                            <h3 className="text-2xl font-bold">{game.name}</h3>
                            <ul className="list-disc pl-6">
                                {game.rules.map((rule) => (
                                    <li key={rule}>{rule}</li>
                                ))}
                            </ul>
                        </div>
                    );
                })}
            </section>

            <section>
                <h2 className="text-3xl font-bold">Maps, walls and gaps</h2>
                <p className="mt-2">
                    Daily maps come in different shapes. <strong>Gaps</strong> are missing cells.{' '}
                    <strong>Walls</strong> (yellow lines) sit between cells: a line of pieces
                    can&apos;t run through a wall, a duck can&apos;t glide through one, and in
                    Connect 4 walls and gaps act as floors. The win rule changes too: maybe four in
                    a row, or no diagonals, or most cells by the end. The Details button on
                    today&apos;s puzzle shows it all.
                </p>
            </section>

            <section>
                <h2 className="text-3xl font-bold">Special cells</h2>
                <p className="mt-2">
                    Some cells hide a special, named after a moment in history. The first piece
                    played there (or duck landing there) sets it off, and then it&apos;s gone.
                </p>
                <ul className="mt-2 flex flex-col gap-3">
                    {Object.values(SPECIALS).map((s) => (
                        <li key={s.id}>
                            <span className="mr-2 text-accent text-2xl" aria-hidden>
                                {specialIcon(s.id)}
                            </span>
                            <strong>{s.name}</strong>: {s.description}
                            <p className="ml-8 text-base opacity-80">{s.historicalEvent}</p>
                        </li>
                    ))}
                </ul>
            </section>

            <section>
                <h2 className="text-3xl font-bold">Power-ups</h2>
                <p className="mt-2">
                    Each day has one power-up, the same for everyone. You can use it once that day,
                    in one daily game, on your turn before you move.
                </p>
                <ul className="mt-2 list-disc pl-6">
                    {Object.values(POWER_UPS).map((p) => (
                        <li key={p.id}>
                            <strong>{p.name}</strong>: {p.description}
                        </li>
                    ))}
                </ul>
            </section>

            <section>
                <h2 className="text-3xl font-bold">Turn timer</h2>
                <p className="mt-2">
                    The host can set a turn timer. If you run out of time, a random move is made for
                    you; after {MAX_TIMEOUTS_IN_A_ROW} timeouts in a row you forfeit the game.
                </p>
            </section>

            <section>
                <h2 className="text-3xl font-bold">The leaderboard</h2>
                <p className="mt-2">
                    Each day&apos;s winners are ranked by time to solve: from the start of your
                    first daily game that day to the end of the game you won. Losing first costs you
                    time, so it pays to win early. A day&apos;s board is live until that date has
                    ended in every time zone, then it&apos;s final.
                </p>
            </section>
        </article>
    </motion.div>
);

export default Guide;
