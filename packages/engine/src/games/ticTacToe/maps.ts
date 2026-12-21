import type { MapDefinition } from '../../core/board';
import type { LineWinRule } from '../../core/lines';

/** The classic board. Daily maps are added in Phase 7. */
export const TIC_TAC_TOE_STANDARD_MAP: MapDefinition = {
    id: 'ttt-standard',
    name: 'Classic',
    layout: ['...', '...', '...'],
};

/** The classic rule: 3 in a row in any direction. */
export const TIC_TAC_TOE_STANDARD_RULE: LineWinRule = { kind: 'line', length: 3, axes: 'all' };
