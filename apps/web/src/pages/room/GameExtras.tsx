import {
    type AnyGameState,
    POWER_UPS,
    SPECIALS,
    type Seat,
    type SpecialId,
    allCoords,
    canUsePowerUp,
    getCell,
    isPowerUpId,
    isSpecialId,
    sabotageTargets,
} from '@tripla/engine';
import {
    MAX_ATTEMPTS,
    MAX_TIMEOUTS_IN_A_ROW,
    type PlayerView,
    type RoomView,
} from '@tripla/protocol';
import classNames from 'classnames';
import { useNow } from '../../hooks/useNow';
import { serverNow } from '../../lib/clock';
import { specialIcon } from '../../lib/specials';

/** "Daily #355 · Attempt 2 of 5", "Practice", or why a daily game doesn't count. */
export function ModeBanner({ room, me }: { room: RoomView; me: PlayerView }) {
    let text: string;
    let counts = false;
    if (room.mode === 'practice') {
        text = "Practice · doesn't count";
    } else if (room.daily?.counts) {
        counts = true;
        text = `Daily #${room.daily.number} · Attempt ${me.attempt ?? '?'} of ${MAX_ATTEMPTS}`;
    } else if (room.daily?.reason === 'different_day') {
        text = "Doesn't count: you two are on different puzzle days (time zones). Classic rules.";
    } else {
        text = "Doesn't count: one of you has finished today's puzzle. Classic rules.";
    }
    return (
        <div
            className={classNames('rounded-full px-4 py-1 text-lg text-center', {
                'bg-accent text-black font-bold': counts,
                'bg-black/30': !counts,
            })}
        >
            {text}
        </div>
    );
}

/** The turn countdown (only with a turn timer), and how many turns each player has timed out. */
export function TurnTimer({ room, players }: { room: RoomView; players: readonly PlayerView[] }) {
    const active = room.turnDeadline !== null && room.status === 'playing';
    useNow(active, 250);
    if (!active || room.turnDeadline === null) return null;
    const seconds = Math.max(0, Math.ceil((room.turnDeadline - serverNow()) / 1000));
    const timedOut = players.filter((p) => room.timeouts[p.seat] > 0);
    return (
        <div className="flex flex-col items-center gap-1" aria-live="off">
            <div
                className={classNames('text-2xl font-bold tabular-nums', {
                    'text-red-300': seconds <= 5,
                })}
            >
                ⏱ {seconds}s
            </div>
            {timedOut.map((p) => (
                <div key={p.userId} className="text-sm opacity-80">
                    {p.nickname}: {room.timeouts[p.seat]} of {MAX_TIMEOUTS_IN_A_ROW} timeouts in a
                    row
                </div>
            ))}
        </div>
    );
}

/** The day's power-up: use it (Forced March) or aim it (Sabotage). */
export function PowerUpBar({
    game,
    seat,
    aiming,
    onUse,
    onAim,
    onCancel,
}: {
    game: AnyGameState;
    seat: Seat;
    aiming: boolean;
    onUse: () => void;
    onAim: () => void;
    onCancel: () => void;
}) {
    const powerUp = game.powerUp;
    if (!powerUp || !isPowerUpId(powerUp.id)) return null;
    const info = POWER_UPS[powerUp.id];
    const available = powerUp.available[seat];
    const nothingToHit = info.needsTarget && sabotageTargets(game, seat).length === 0;
    const usable = canUsePowerUp(game, seat) && !nothingToHit;

    if (powerUp.extraTurnFor === seat) {
        return <p className="text-lg text-accent">{info.name}: you move again after this move.</p>;
    }
    if (aiming) {
        return (
            <div className="flex items-center gap-3 text-lg">
                <span className="text-accent">
                    Pick one of your opponent&apos;s pieces to remove.
                </span>
                <button className="rounded-md bg-black/40 px-3 py-1" onClick={onCancel}>
                    Cancel
                </button>
            </div>
        );
    }
    return (
        <div className="flex flex-wrap items-center justify-center gap-3 text-lg">
            <button
                className="rounded-lg bg-accent px-4 py-2 font-bold text-black disabled:opacity-40 disabled:cursor-not-allowed"
                disabled={!usable}
                onClick={info.needsTarget ? onAim : onUse}
                title={info.description}
            >
                {available ? `Use ${info.name}` : `${info.name} used`}
            </button>
            <span className="max-w-md text-sm opacity-80">
                {!available
                    ? "You've used today's power-up."
                    : nothingToHit
                      ? `${info.description} Nothing to remove yet.`
                      : `${info.description} Once a day, on your turn.`}
            </span>
        </div>
    );
}

/** What the special cells still on the board do. */
export function SpecialsLegend({ game }: { game: AnyGameState }) {
    if (!('board' in game)) return null;
    const ids = new Set<SpecialId>();
    for (const c of allCoords(game.board)) {
        const special = getCell(game.board, c)?.special ?? null;
        if (isSpecialId(special)) ids.add(special);
    }
    if (ids.size === 0) return null;
    return (
        <ul className="flex max-w-2xl flex-col gap-1 text-base">
            {[...ids].map((id) => (
                <li key={id}>
                    <span className="mr-2 text-accent" aria-hidden>
                        {specialIcon(id)}
                    </span>
                    <strong>{SPECIALS[id].name}:</strong> {SPECIALS[id].description}
                </li>
            ))}
        </ul>
    );
}

/** After a counted game: what it meant for your day. */
export function DailyOutcome({ room, me }: { room: RoomView; me: PlayerView }) {
    const result = room.game?.result;
    if (room.status !== 'finished' || !room.daily?.counts || !result || me.attempt === null)
        return null;
    const won = result.status === 'won' && result.winner === me.seat;
    const left = MAX_ATTEMPTS - me.attempt;
    return (
        <p className="text-xl text-center">
            {won
                ? `Puzzle solved on attempt ${me.attempt}! Your day is done: see how you rank on the leaderboard.`
                : left > 0
                  ? `That used attempt ${me.attempt}. ${left} ${left === 1 ? 'attempt' : 'attempts'} left today.`
                  : "That was your last attempt today. There's a new puzzle tomorrow."}
        </p>
    );
}
