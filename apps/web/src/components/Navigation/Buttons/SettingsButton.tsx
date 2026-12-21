import { motion } from 'framer-motion';
import { useState } from 'react';
import SettingsModal from '../../SettingsModal/SettingsModal';
import type { HeroIcon } from '../NavItems';

interface SettingsButtonProps {
    content: string;
    Icon: HeroIcon;
}

const SettingsButton = ({ content, Icon }: SettingsButtonProps) => {
    const [modal, setModal] = useState(false);

    return (
        <motion.div
            initial={{ y: '-55vh' }}
            animate={{ y: 0 }}
            transition={{ delay: 1.2, duration: 1, type: 'spring', stiffness: 70 }}
            className="h-full overflow-hidden max-md:flex-1"
        >
            <SettingsModal modal={modal} setModal={setModal} />
            <button
                onClick={() => setModal(true)}
                aria-label={content}
                className="group hover:bg-primary hover:rounded-lg focus:bg-secondary focus:rounded-lg flex flex-col transition-all duration-500 flex-initial justify-center place-items-center content-center h-full w-full"
            >
                <Icon className="text-secondary group-focus:text-primary w-10 h-10 md:w-16 md:h-16 pt-1 md:pt-2" />
                <span className="max-md:hidden text-nav max-w-0 whitespace-nowrap overflow-hidden transition-all duration-1000 ease-in-out group-hover:max-w-md group-focus:max-w-md group-focus:text-white group-hover:p-2 group-focus:p-2">
                    {content}
                </span>
            </button>
        </motion.div>
    );
};

export default SettingsButton;
