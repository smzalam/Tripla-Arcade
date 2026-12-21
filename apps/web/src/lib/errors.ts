import type { AuthErrorCode, ErrorCode } from '@tripla/protocol';

/** Errors a request can end with: the server's, plus "the server never answered" / "couldn't reach it". */
export type ClientErrorCode = ErrorCode | AuthErrorCode | 'timeout' | 'network';

export type ClientResult<T = null> = { ok: true; data: T } | { ok: false; error: ClientErrorCode };

const MESSAGES: Record<ClientErrorCode, string> = {
    game_over: 'The game is already over.',
    not_your_turn: "It's not your turn.",
    invalid_cell: "You can't play there.",
    occupied: 'That cell is already taken.',
    invalid_move: "That move isn't allowed.",
    wrong_board: 'You have to play in the highlighted small board.',
    not_started: 'Wait for the countdown to finish.',
    too_fast: "That's faster than anyone can type. Slow down!",
    no_power_up: 'No power-up left to use.',
    invalid_target: "The power-up can't be used on that cell.",
    not_host: 'Only the host can change the settings.',
    already_started: 'The game has started: settings are locked.',
    bad_request: 'Something was wrong with that request.',
    room_not_found: 'No room with that code. Check it and try again.',
    room_full: 'That room is full, or its game has already started.',
    not_in_room: "You're not in a room.",
    game_not_started: 'Waiting for an opponent first.',
    game_not_finished: 'The game is still going.',
    opponent_left: 'Your opponent has left.',
    server_error: 'Something went wrong on the server. Please try again.',
    not_signed_in: 'Your session ended. Refresh the page and try again.',
    username_taken: 'That username is taken. Try another one.',
    invalid_credentials: "That username and password don't match.",
    already_registered: "You're already signed in to an account.",
    in_room: 'Leave your game first.',
    forbidden_origin: 'This site is not allowed to sign in to the game server.',
    rate_limited: 'Too many tries. Wait a few minutes and try again.',
    timeout: "The server didn't answer. Check your connection and try again.",
    network: "Couldn't reach the server. Check your connection and try again.",
};

export const errorMessage = (code: ClientErrorCode): string => MESSAGES[code];
