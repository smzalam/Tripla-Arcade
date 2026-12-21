import classnames from 'classnames';
import { useState } from 'react';

interface SettingsToggleButtonProps {
    settingName: string;
    settingToggle: () => void;
    margin_top?: string;
    margin_bottom?: string;
    /** Starting position of the switch. */
    initiallyOn?: boolean;
}

const SettingsToggleButton = ({
    settingName,
    settingToggle,
    margin_top,
    margin_bottom,
    initiallyOn = false,
}: SettingsToggleButtonProps) => {
    const [isSelected, setIsSelected] = useState(initiallyOn);

    return (
        <div className="flex justify-around pr-10">
            <div
                className={classnames(
                    'grow flex items-center justify-center',
                    margin_top,
                    margin_bottom,
                )}
            >
                <p>{settingName}</p>
            </div>
            <button
                role="switch"
                aria-checked={isSelected}
                aria-label={settingName}
                onClick={() => {
                    setIsSelected(!isSelected);
                    settingToggle();
                }}
                className={classnames(
                    'shrink flex w-40 h-max bg-gray-600 mx-7 my-3 transition-all duration-500',
                    { 'bg-secondary': isSelected },
                    margin_top,
                    margin_bottom,
                )}
            >
                <span
                    className={classnames(
                        'h-8 w-10 bg-black transition-all duration-50 shadow-lg',
                        {
                            'ml-32': isSelected,
                        },
                    )}
                />
            </button>
        </div>
    );
};

export default SettingsToggleButton;
