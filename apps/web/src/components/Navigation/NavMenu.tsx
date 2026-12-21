import { Cog8ToothIcon } from '@heroicons/react/24/outline';
import classNames from 'classnames';
import { motion } from 'framer-motion';
import NavButtons from './Buttons/NavButtons';
import SettingsButton from './Buttons/SettingsButton';
import { NavItems } from './NavItems';

interface NavMenuProps {
    isActive: string;
    setIsActive: (url: string) => void;
}

function NavMenu({ isActive, setIsActive }: NavMenuProps) {
    return (
        <motion.nav
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.5, ease: 'easeOut' }}
            className={classNames(
                'font-body flex flex-initial transition justify-center p-4',
                { 'flex-row': isActive === '/' },
                { 'md:flex-col max-md:justify-around max-md:p-1': isActive !== '/' },
            )}
        >
            {NavItems.map((item, idx) => (
                <motion.div
                    key={item.name}
                    className="max-md:flex-1"
                    initial={{ y: '-55vh' }}
                    animate={{ y: 0 }}
                    transition={{
                        delay: (idx + 1) * 0.3,
                        duration: 0.5,
                        type: 'spring',
                        stiffness: 70,
                    }}
                >
                    <NavButtons
                        isActive={isActive}
                        setIsActive={setIsActive}
                        url={item.url}
                        Icon={item.Icon}
                        label={item.name}
                    />
                </motion.div>
            ))}
            <SettingsButton content="Settings" Icon={Cog8ToothIcon} />
        </motion.nav>
    );
}

export default NavMenu;
