import { createContext, useContext } from 'react';

/**
 * This browser's preferences (saved in localStorage). Game settings such as the turn timer
 * belong to a room instead, and are chosen by its host.
 */
export interface SettingsContextValue {
    readonly lightMode: boolean;
    toggleLightMode(): void;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

export function useSettings(): SettingsContextValue {
    const value = useContext(SettingsContext);
    if (!value) throw new Error('useSettings must be used inside <SettingsProvider>');
    return value;
}
