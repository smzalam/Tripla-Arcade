import classNames from 'classnames';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import NavMenu from '../components/Navigation/NavMenu';
import StatusBanner from '../components/StatusBanner';
import { useNavigation } from '../context/NavigationContext';
import { useRoom } from '../context/RoomContext';
import Navigation from '../navigation/RouteNavigation';
import Home from './Home';
import RoomScreen from './room/RoomScreen';

/**
 * The whole app. In a room (including straight after a refresh), the room fills the screen;
 * otherwise it's the menu plus the open section.
 */
const Dashboard = () => {
    const { isActive, setIsActive } = useNavigation();
    const { room } = useRoom();
    const inRoom = room !== null;

    return (
        <motion.div
            layout
            className={classNames('bg-background w-full grid', {
                'md:grid-cols-[0.2fr_2fr]': !inRoom,
            })}
        >
            <StatusBanner />
            <AnimatePresence mode="wait">
                {inRoom ? (
                    <RoomScreen key="room" />
                ) : (
                    <LayoutGroup key="menu">
                        <motion.div
                            layout="position"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{
                                duration: 2,
                                ease: 'easeInOut',
                                layout: { type: 'spring', duration: 0.5, stiffness: 45 },
                            }}
                            className={classNames(
                                'flex justify-evenly',
                                {
                                    'flex-col md:flex-row w-screen h-screen md:h-auto justify-center':
                                        isActive === '/',
                                },
                                {
                                    'md:ml-10 md:flex-col md:h-screen max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:border-t max-md:border-white/10 max-md:bg-background':
                                        isActive !== '/',
                                },
                            )}
                        >
                            <Home isActive={isActive} setIsActive={setIsActive} />
                            <NavMenu isActive={isActive} setIsActive={setIsActive} />
                        </motion.div>
                        <Navigation isActive={isActive} />
                    </LayoutGroup>
                )}
            </AnimatePresence>
        </motion.div>
    );
};

export default Dashboard;
