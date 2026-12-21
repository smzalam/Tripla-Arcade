import classNames from 'classnames';
import { motion } from 'framer-motion';

interface HomeProps {
    isActive: string;
    setIsActive: (url: string) => void;
}

const Home = ({ isActive, setIsActive }: HomeProps) => (
    <motion.button
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 1 }}
        className={classNames(
            'pr-3 pl-3 font-heading text-text text-7xl col-start-1 col-end-4 justify-self-center place-self-center',
            { 'max-md:hidden': isActive !== '/' },
        )}
        onClick={() => setIsActive('/')}
    >
        {isActive === '/' ? 'tripla arcade' : 'tripla'}
    </motion.button>
);

export default Home;
