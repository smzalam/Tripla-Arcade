import type { ErrorCode } from '@tripla/protocol';

/** Errors a request can end with: the server's, plus "the server never answered". */
export type ClientErrorCode = ErrorCode | 'timeout';

export type ClientResult<T = null> = { ok: true; data: T } | { ok: false; error: ClientErrorCode };

const MESSAGES: Record<ClientErrorCode, string> = {
    game_over: 'The game is already over.',
    not_your_turn: "It's not your turn.",
    invalid_cell: "You can't play there.",
    occupied: 'That cell is already taken.',
    bad_request: 'Something was wrong with that request.',
    room_not_found: 'No room with that code. Check it and try again.',
    room_full: 'That room is full, or its game has already started.',
    not_in_room: "You're not in a room.",
    game_not_started: 'Waiting for an opponent first.',
    game_not_finished: 'The game is still going.',
    opponent_left: 'Your opponent has left.',
    server_error: 'Something went wrong on the server. Please try again.',
    timeout: "The server didn't answer. Check your connection and try again.",
};

export const errorMessage = (code: ClientErrorCode): string => MESSAGES[code];
