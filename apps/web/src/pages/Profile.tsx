import { NICKNAME_PATTERN } from '@tripla/protocol';
import { type FormEvent, useState } from 'react';
import AuthForm from '../components/Account/AuthForm';
import StatsPanel from '../components/Daily/StatsPanel';
import { useDaily } from '../context/DailyContext';
import { useRoom } from '../context/RoomContext';
import { errorMessage } from '../lib/errors';

/** Who you are: display name, stats, today's power-up, and your account. */
const Profile = () => {
    const { user, logOut } = useRoom();
    const { daily } = useDaily();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    if (!user) return <div className="text-text p-10 text-3xl">Connecting...</div>;

    const onLogOut = async () => {
        setBusy(true);
        setError(null);
        const result = await logOut();
        setBusy(false);
        if (!result.ok) setError(errorMessage(result.error));
    };

    const powerUp = daily?.puzzle.powerUp ?? null;

    return (
        <div className="h-screen overflow-y-auto text-text px-4 py-6 max-md:pb-28 sm:p-10">
            <div className="flex flex-col gap-8 max-w-2xl">
                <NicknameForm key={user.nickname} nickname={user.nickname} />

                {daily && (
                    <section aria-labelledby="stats-heading" className="flex flex-col gap-3">
                        <h3 id="stats-heading" className="text-2xl font-bold">
                            Stats
                        </h3>
                        <StatsPanel stats={daily.stats} highlight={daily.progress.wonAtAttempt} />
                    </section>
                )}

                {daily && (
                    <section aria-labelledby="powerup-heading">
                        <h3 id="powerup-heading" className="text-2xl font-bold">
                            Today&apos;s power-up
                        </h3>
                        {powerUp ? (
                            <p className="text-lg">
                                <strong>{powerUp.name}</strong>: {powerUp.description}{' '}
                                {daily.progress.powerUpUsed
                                    ? "You've used it today."
                                    : 'Ready to use in a daily game.'}
                            </p>
                        ) : (
                            <p className="text-lg">No power-up today (it&apos;s a typing race).</p>
                        )}
                        <p className="text-base opacity-80">
                            Your previous days are listed under Games.
                        </p>
                    </section>
                )}

                <section aria-labelledby="account-heading" className="flex flex-col gap-4">
                    <h3 id="account-heading" className="text-2xl font-bold">
                        Account
                    </h3>
                    {user.username ? (
                        <>
                            <p className="text-xl">
                                Signed in as <strong>{user.username}</strong>. Sign in on any device
                                to carry on there.
                            </p>
                            <button
                                onClick={() => void onLogOut()}
                                disabled={busy}
                                className="self-start bg-yellow-500 text-black hover:bg-primary hover:text-text disabled:opacity-50 rounded-lg px-6 py-3 text-xl"
                            >
                                {busy ? 'Logging out...' : 'Log out'}
                            </button>
                            {error && (
                                <p role="alert" className="text-red-300">
                                    {error}
                                </p>
                            )}
                        </>
                    ) : (
                        <>
                            <p className="text-xl">
                                You&apos;re playing as a guest. Your streak and stats are saved for
                                this browser; make an account to play on other devices too.
                            </p>
                            <AuthForm />
                        </>
                    )}
                </section>
            </div>
        </div>
    );
};

/** Your display name, with a form to change it. */
function NicknameForm({ nickname }: { nickname: string }) {
    const { setNickname } = useRoom();
    const [editing, setEditing] = useState(false);
    const [value, setValue] = useState(nickname);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const name = value.trim();
        if (!NICKNAME_PATTERN.test(name)) {
            setError("Use 3–24 letters, numbers, spaces or _ . ' -");
            return;
        }
        setBusy(true);
        setError(null);
        const result = await setNickname(name);
        setBusy(false);
        if (result.ok) setEditing(false);
        else setError(errorMessage(result.error));
    };

    if (!editing) {
        return (
            <div className="flex flex-wrap items-center gap-4">
                <h2 className="text-4xl font-bold">{nickname}</h2>
                <button
                    className="rounded-md bg-secondary px-3 py-1 text-lg"
                    onClick={() => setEditing(true)}
                >
                    Change name
                </button>
            </div>
        );
    }
    return (
        <form onSubmit={(e) => void submit(e)} className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-3 text-xl">
                Display name
                <input
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                    maxLength={24}
                    className="rounded-md px-3 py-2 text-black"
                    autoFocus
                />
            </label>
            <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-accent px-4 py-2 text-lg text-black"
            >
                Save
            </button>
            <button
                type="button"
                className="rounded-md bg-secondary px-4 py-2 text-lg"
                onClick={() => setEditing(false)}
            >
                Cancel
            </button>
            {error && (
                <p role="alert" className="w-full text-red-300">
                    {error}
                </p>
            )}
        </form>
    );
}

export default Profile;
