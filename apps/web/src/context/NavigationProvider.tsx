import { type ReactNode, useMemo, useState } from 'react';
import { NavigationContext } from './NavigationContext';

export function NavigationProvider({ children }: { children: ReactNode }) {
    const [isActive, setIsActive] = useState('/');
    const value = useMemo(() => ({ isActive, setIsActive }), [isActive]);
    return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}
