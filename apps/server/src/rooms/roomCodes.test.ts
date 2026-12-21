import { ROOM_CODE_ALPHABET, ROOM_CODE_LENGTH } from '@tripla/protocol';
import { describe, expect, it } from 'vitest';
import { generateRoomCode, isValidRoomCode, normalizeRoomCode } from './roomCodes';

describe('room codes', () => {
    it('generates valid codes', () => {
        for (let i = 0; i < 200; i++) {
            const code = generateRoomCode();
            expect(code).toHaveLength(ROOM_CODE_LENGTH);
            expect(isValidRoomCode(code)).toBe(true);
        }
    });

    it('never uses easily confused characters', () => {
        for (const char of '0O1IL') expect(ROOM_CODE_ALPHABET).not.toContain(char);
    });

    it('tidies typed codes', () => {
        expect(normalizeRoomCode(' k7q-m2x ')).toBe('K7QM2X');
        expect(normalizeRoomCode('k7q m2x')).toBe('K7QM2X');
    });

    it('rejects codes of the wrong length or with other characters', () => {
        expect(isValidRoomCode('ABCDE')).toBe(false);
        expect(isValidRoomCode('ABCDEFG')).toBe(false);
        expect(isValidRoomCode('ABCDE0')).toBe(false);
        expect(isValidRoomCode('abcdef')).toBe(false);
    });
});
