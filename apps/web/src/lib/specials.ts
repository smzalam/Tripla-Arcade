import type { SpecialId } from '@tripla/engine';

/** How each special cell is marked on the board (and in legends). */
export const SPECIAL_ICONS: Record<SpecialId, string> = {
    rubicon: '⚔',
    'trojan-horse': '♞',
    'berlin-wall': '⛏',
};

export const specialIcon = (id: string | null): string =>
    id && id in SPECIAL_ICONS ? SPECIAL_ICONS[id as SpecialId] : '★';
