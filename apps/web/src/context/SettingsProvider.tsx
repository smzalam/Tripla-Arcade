import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { SettingsContext } from './SettingsContext';

export function SettingsProvider({ children }: { children: ReactNode }) {
    const [lightMode, setLightMode] = useState(false);
    // Placeholders until Phase 8 makes these per-room settings.
    const [, setTimer] = useState(false);
    const [, setWalls] = useState(false);
    const [, setPowerUps] = useState(false);

    // The theme is a class on <html>: tailwind's `dark:` styles and the CSS variables in index.css key off it.
    useEffect(() => {
        document.documentElement.classList.toggle('dark', !lightMode);
        document.documentElement.classList.toggle('light', lightMode);
    }, [lightMode]);

    const value = useMemo(
        () => ({
            lightMode,
            toggleLightMode: () => setLightMode((on) => !on),
            toggleTimer: () => setTimer((on) => !on),
            toggleWalls: () => setWalls((on) => !on),
            togglePowerUps: () => setPowerUps((on) => !on),
        }),
        [lightMode],
    );

    return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}
