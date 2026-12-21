import { createContext, useContext } from 'react';

/**
 * Player preferences. Only the theme does anything yet: timer, walls and power-ups
 * become per-room settings chosen before a game starts (Phase 8).
 */
export interface SettingsContextValue {
    readonly lightMode: boolean;
    toggleLightMode(): void;
    toggleTimer(): void;
    toggleWalls(): void;
    togglePowerUps(): void;
}

export const SettingsContext = createContext<SettingsContextValue | null>(null);

export function useSettings(): SettingsContextValue {
    const value = useContext(SettingsContext);
    if (!value) throw new Error('useSettings must be used inside <SettingsProvider>');
    return value;
}
