import type { MapDefinition } from '../../core/board';
import type { LineWinRule } from '../../core/lines';

/** The classic 7 columns × 6 rows. */
export const CONNECT_4_STANDARD_MAP: MapDefinition = {
    id: 'c4-standard',
    name: 'Classic',
    layout: ['.......', '.......', '.......', '.......', '.......', '.......'],
};

/** The classic rule: 4 in a row in any direction. */
export const CONNECT_4_STANDARD_RULE: LineWinRule = { kind: 'line', length: 4, axes: 'all' };
