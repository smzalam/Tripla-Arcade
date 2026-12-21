import classNames from 'classnames';
import { AnimatePresence, motion } from 'framer-motion';
import ChooseGame from '../pages/ChooseGame';
import Guide from '../pages/Guide';
import Leaderboard from '../pages/Leaderboard';
import Profile from '../pages/Profile';

/** Shows the section picked in the menu. */
function Navigation({ isActive }: { isActive: string }) {
    return (
        <motion.div
            layout
            className={classNames({ hidden: isActive === '/' }, { grid: isActive !== '/' })}
        >
            <AnimatePresence>
                {isActive === '/guide' && <Guide key="guide" />}
                {isActive === '/choose_games' && <ChooseGame key="chooseGame" />}
                {isActive === '/profile' && <Profile key="profile" />}
                {isActive === '/leaderboard' && <Leaderboard key="leaderboard" />}
            </AnimatePresence>
        </motion.div>
    );
}

export default Navigation;
