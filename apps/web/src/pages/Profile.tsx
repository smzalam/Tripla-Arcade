import { useRoom } from '../context/RoomContext';

/** Placeholder: Phase 9 adds stats, history and today's power-up. */
const Profile = () => {
    const { session } = useRoom();
    return (
        <div className="text-text p-10 text-3xl">
            {session ? `You're playing as ${session.nickname}.` : 'Connecting...'}
        </div>
    );
};

export default Profile;
