import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, USERNAME_PATTERN } from '@tripla/protocol';
import classNames from 'classnames';
import { type FormEvent, useId, useState } from 'react';
import { useRoom } from '../../context/RoomContext';
import { errorMessage } from '../../lib/errors';

type Mode = 'signup' | 'login';

const MODES: { mode: Mode; label: string }[] = [
    { mode: 'signup', label: 'Sign up' },
    { mode: 'login', label: 'Log in' },
];

/** Checked here first so the player gets an answer at once; the server checks again. */
const problemWith = (mode: Mode, username: string, password: string): string | null => {
    if (mode === 'login') return null; // any mistake gets the same "doesn't match" answer
    if (!USERNAME_PATTERN.test(username))
        return 'Usernames are 3–20 letters, digits or underscores.';
    if (password.length < PASSWORD_MIN_LENGTH)
        return `Passwords need at least ${PASSWORD_MIN_LENGTH} characters.`;
    return null;
};

/** Sign up (turn this guest into an account) or log in to an existing one. */
function AuthForm() {
    const { signUp, logIn } = useRoom();
    const [mode, setMode] = useState<Mode>('signup');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const id = useId();

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const problem = problemWith(mode, username, password);
        if (problem) return setError(problem);

        setBusy(true);
        setError(null);
        const result = await (mode === 'signup' ? signUp : logIn)(username, password);
        setBusy(false);
        // On success the page switches to the signed-in view by itself.
        if (!result.ok) setError(errorMessage(result.error));
    };

    const switchTo = (next: Mode) => {
        setMode(next);
        setError(null);
    };

    return (
        <form
            onSubmit={(event) => void submit(event)}
            className="flex flex-col gap-4 bg-secondary rounded-lg p-6"
        >
            <div role="tablist" className="flex gap-2">
                {MODES.map(({ mode: m, label }) => (
                    <button
                        key={m}
                        type="button"
                        role="tab"
                        aria-selected={mode === m}
                        onClick={() => switchTo(m)}
                        className={classNames('rounded-lg px-4 py-2 text-xl', {
                            'bg-yellow-500 text-black': mode === m,
                            'text-primary hover:bg-primary hover:text-text': mode !== m,
                        })}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <label htmlFor={`${id}-username`} className="text-primary font-bold">
                Username
            </label>
            <input
                id={`${id}-username`}
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                autoComplete="username"
                maxLength={20}
                spellCheck={false}
                required
                className="bg-white rounded-lg p-3 text-xl text-black"
            />

            <label htmlFor={`${id}-password`} className="text-primary font-bold">
                Password
            </label>
            <input
                id={`${id}-password`}
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                maxLength={PASSWORD_MAX_LENGTH}
                required
                className="bg-white rounded-lg p-3 text-xl text-black"
            />

            {mode === 'signup' ? (
                <p className="text-primary">
                    Your games so far come with you, and your username becomes your name.
                </p>
            ) : (
                <p className="text-primary">
                    This browser switches to that account. What you played as a guest stays with the
                    guest.
                </p>
            )}

            {error && (
                <p role="alert" className="text-red-700 font-bold">
                    {error}
                </p>
            )}

            <button
                type="submit"
                disabled={busy}
                className="bg-yellow-500 text-black hover:bg-primary hover:text-text active:bg-black active:text-text disabled:opacity-50 rounded-lg py-3 text-2xl"
            >
                {busy ? 'One moment...' : mode === 'signup' ? 'Create account' : 'Log in'}
            </button>
        </form>
    );
}

export default AuthForm;
