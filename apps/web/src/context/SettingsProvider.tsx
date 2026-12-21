import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { SettingsContext } from './SettingsContext';

const STORAGE_KEY = 'tripla-theme';

const savedLightMode = (): boolean => {
    try {
        return localStorage.getItem(STORAGE_KEY) === 'light';
    } catch {
        return false; // storage blocked: dark by default
    }
};

export function SettingsProvider({ children }: { children: ReactNode }) {
    const [lightMode, setLightMode] = useState(savedLightMode);

    // The theme is a class on <html>: tailwind's `dark:` styles and the CSS variables in index.css key off it.
    useEffect(() => {
        document.documentElement.classList.toggle('dark', !lightMode);
        document.documentElement.classList.toggle('light', lightMode);
        try {
            localStorage.setItem(STORAGE_KEY, lightMode ? 'light' : 'dark');
        } catch {
            // Not saved; it still applies until the page is closed.
        }
    }, [lightMode]);

    const value = useMemo(
        () => ({ lightMode, toggleLightMode: () => setLightMode((on) => !on) }),
        [lightMode],
    );

    return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}
