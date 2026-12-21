import { type QuillThrillState, type Seat, accuracyOf, otherSeat, wpmOf } from '@tripla/engine';
import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { useNow } from '../hooks/useNow';
import type { GameViewProps } from './types';

const REPORT_EVERY_MS = 250;

/** Length of the part of `typed` that matches the start of `text`. */
const matchingPrefix = (typed: string, text: string): number => {
    let i = 0;
    while (i < typed.length && i < text.length && typed[i] === text[i]) i++;
    return i;
};

/** A typing race: type the passage; a typo blocks you until you fix it. */
function QuillThrillView({
    state,
    seat,
    me,
    opponent,
    connected,
    serverNow,
    onMove,
}: GameViewProps<QuillThrillState>) {
    const text = state.passage.text;
    const playing = state.result.status === 'playing';
    useNow(playing, 200); // re-render a few times a second for the countdown and clock
    const now = serverNow();

    const [value, setValue] = useState('');
    const [mistakes, setMistakes] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const input = useRef<HTMLInputElement>(null);

    const correct = matchingPrefix(value, text);
    const hasTypo = value.length > correct;
    const started = now >= state.startsAt;
    const iFinished = state.finishedAt[seat] !== null;
    const canType = connected && playing && started && !iFinished;

    // Focus the box as soon as the countdown ends.
    useEffect(() => {
        if (canType) input.current?.focus();
    }, [canType]);

    // Report progress to the server a few times a second (only ever forwards: the server refuses going back).
    const sent = useRef({ typed: 0, mistakes: 0 });
    const latest = useRef({ correct, mistakes, canType, onMove });
    useEffect(() => {
        latest.current = { correct, mistakes, canType, onMove };
    });
    useEffect(() => {
        const send = () => {
            const { correct: typed, mistakes: m, canType: ok, onMove: move } = latest.current;
            const report = { typed: Math.max(typed, sent.current.typed), mistakes: m };
            if (
                !ok ||
                (report.typed === sent.current.typed && report.mistakes === sent.current.mistakes)
            )
                return;
            sent.current = report;
            void move(report).then(setError);
        };
        const id = setInterval(send, REPORT_EVERY_MS);
        return () => clearInterval(id);
    }, []);

    const onChange = (event: ChangeEvent<HTMLInputElement>) => {
        const next = event.target.value;
        const nextCorrect = matchingPrefix(next, text);
        // While there's a typo you can only delete: further typing is ignored.
        if (hasTypo && next.length > value.length) return;
        if (next.length > value.length && nextCorrect < next.length) setMistakes((m) => m + 1);
        setValue(next);
        if (nextCorrect === text.length) {
            // Finished: report at once rather than waiting for the next tick.
            sent.current = { typed: text.length, mistakes };
            void onMove({ typed: text.length, mistakes }).then(setError);
        }
    };

    const them = otherSeat(seat);
    const myProgress = Math.max(correct, state.progress[seat]);
    const secondsToStart = Math.ceil((state.startsAt - now) / 1000);
    const secondsLeft = Math.max(0, Math.ceil((state.endsAt - now) / 1000));

    return (
        <div className="flex w-[min(90vw,48rem)] flex-col gap-4">
            <div className="flex justify-between text-lg">
                <span>{state.passage.title}</span>
                {playing && started && <span aria-live="off">{secondsLeft}s left</span>}
            </div>

            <Track
                label={`${me.nickname} (you)`}
                progress={myProgress}
                total={text.length}
                seat={seat}
            />
            <Track
                label={opponent?.nickname ?? 'Opponent'}
                progress={state.progress[them]}
                total={text.length}
                seat={them}
            />

            {playing && !started ? (
                <div className="text-center text-7xl font-bold text-accent" aria-live="assertive">
                    {secondsToStart}
                </div>
            ) : (
                <p
                    className="font-mono text-lg sm:text-xl leading-relaxed rounded-lg bg-black/30 p-4"
                    aria-label="Passage"
                >
                    <span className="text-green-400">{text.slice(0, correct)}</span>
                    {correct < text.length && (
                        <span
                            className={
                                hasTypo
                                    ? 'bg-red-600 text-white'
                                    : 'underline decoration-accent decoration-4'
                            }
                        >
                            {text[correct] === ' ' && hasTypo ? '␣' : text[correct]}
                        </span>
                    )}
                    <span className="opacity-60">{text.slice(correct + 1)}</span>
                </p>
            )}

            <input
                ref={input}
                aria-label="Type the passage here"
                value={value}
                onChange={onChange}
                onPaste={(event) => event.preventDefault()}
                onDrop={(event) => event.preventDefault()}
                disabled={!canType}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                className={`rounded-lg p-3 font-mono text-xl text-black outline-none border-4 ${hasTypo ? 'border-red-500 bg-red-100' : 'border-transparent bg-white'}`}
                placeholder={
                    started
                        ? iFinished
                            ? 'Done! Waiting for the result...'
                            : 'Start typing...'
                        : 'Get ready...'
                }
            />
            {hasTypo && <p className="text-red-300">Typo! Delete it to carry on.</p>}
            {error && <p className="text-red-300">{error}</p>}

            {!playing && (
                <div className="grid grid-cols-2 gap-4 text-lg" aria-label="Race stats">
                    {([seat, them] as Seat[]).map((s) => {
                        const ms = (state.finishedAt[s] ?? state.endsAt) - state.startsAt;
                        return (
                            <div key={s} className="rounded-lg bg-black/30 p-3">
                                <div className="font-bold">
                                    {s === seat ? 'You' : (opponent?.nickname ?? 'Opponent')}
                                </div>
                                <div>{Math.round(wpmOf(state.progress[s], ms))} WPM</div>
                                <div>
                                    {Math.round(
                                        accuracyOf(state.progress[s], state.mistakes[s]) * 100,
                                    )}
                                    % accuracy
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function Track({
    label,
    progress,
    total,
    seat,
}: {
    label: string;
    progress: number;
    total: number;
    seat: Seat;
}) {
    const percent = total === 0 ? 0 : Math.round((progress / total) * 100);
    return (
        <div>
            <div className="flex justify-between text-sm">
                <span>{label}</span>
                <span>{percent}%</span>
            </div>
            <div
                className="h-3 rounded-full bg-black/40"
                role="progressbar"
                aria-label={`${label} progress`}
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
            >
                <div
                    className={`h-3 rounded-full transition-all ${seat === 0 ? 'bg-[#a78bfa]' : 'bg-[#eab308]'}`}
                    style={{ width: `${percent}%` }}
                />
            </div>
        </div>
    );
}

export default QuillThrillView;
