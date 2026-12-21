import classNames from 'classnames';
import type { HeroIcon } from '../NavItems';

interface NavButtonsProps {
    isActive: string;
    setIsActive: (url: string) => void;
    url: string;
    Icon: HeroIcon;
    label: string;
}

const NavButtons = ({ isActive, setIsActive, url, Icon, label }: NavButtonsProps) => {
    return (
        <button
            onClick={() => setIsActive(url)}
            aria-current={isActive === url ? 'page' : undefined}
            className={classNames(
                'group flex flex-col transition-all duration-500 flex-initial justify-center place-items-center h-full w-full',
                { 'bg-secondary rounded-lg': isActive === url },
                { 'hover:bg-primary hover:rounded-lg': isActive !== url },
            )}
        >
            <Icon
                className={classNames(
                    'w-16 h-16 pt-2',
                    { 'text-primary': isActive === url },
                    { 'text-secondary': isActive !== url },
                )}
            />
            <span
                className={classNames(
                    'max-w-0 whitespace-nowrap overflow-hidden transition-all duration-1000 ease-in-out group-hover:max-w-md group-hover:p-2 ',
                    { 'max-w-md text-white p-2': isActive === url },
                    { 'text-nav': isActive !== url },
                )}
            >
                {label}
            </span>
        </button>
    );
};

export default NavButtons;
