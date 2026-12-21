import { createContext, useContext } from 'react';

/** Which section is open: '/' (home), '/choose_games', '/guide' or '/profile'. */
export interface NavigationContextValue {
    readonly isActive: string;
    setIsActive(url: string): void;
}

export const NavigationContext = createContext<NavigationContextValue | null>(null);

export function useNavigation(): NavigationContextValue {
    const value = useContext(NavigationContext);
    if (!value) throw new Error('useNavigation must be used inside <NavigationProvider>');
    return value;
}
