import { useState } from 'react';
import AuthForm from '../components/Account/AuthForm';
import { useRoom } from '../context/RoomContext';
import { errorMessage } from '../lib/errors';

/** Who you are, and your account. Phase 9 adds stats, history and today's power-up. */
const Profile = () => {
    const { user, logOut } = useRoom();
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

    return (
        <div className="text-text p-10 flex flex-col gap-6 max-w-xl">
            <h2 className="text-4xl font-bold">{user.nickname}</h2>
            {user.username ? (
                <>
                    <p className="text-xl">
                        Signed in as <strong>{user.username}</strong>. Sign in on any device to carry on there.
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
                        You&apos;re playing as a guest. Your games are saved in this browser; make an account to
                        play on other devices too.
                    </p>
                    <AuthForm />
                </>
            )}
        </div>
    );
};

export default Profile;
