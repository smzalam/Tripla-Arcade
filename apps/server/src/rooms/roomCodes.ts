import { randomInt } from 'node:crypto';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@tripla/protocol';

/** A random code like "K7QM2X". */
export const generateRoomCode = (random: (max: number) => number = randomInt): string =>
    Array.from({ length: ROOM_CODE_LENGTH }, () => ROOM_CODE_ALPHABET[random(ROOM_CODE_ALPHABET.length)]).join('');

/** Tidies what a person typed: "k7q m2x" / "k7q-m2x" → "K7QM2X". */
export const normalizeRoomCode = (input: string): string => input.toUpperCase().replace(/[\s-]/g, '');

export const isValidRoomCode = (code: string): boolean =>
    code.length === ROOM_CODE_LENGTH && [...code].every((char) => ROOM_CODE_ALPHABET.includes(char));
