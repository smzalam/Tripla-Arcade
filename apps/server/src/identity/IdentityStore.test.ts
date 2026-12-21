import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '../db/client';
import { openTestDatabase, resetDatabase } from '../testing/database';
import { IdentityStore, SESSION_TTL_MS } from './IdentityStore';

const DAY_MS = 24 * 60 * 60 * 1000;

let database: Database;
let now: number;
let store: IdentityStore;

beforeAll(async () => {
    database = await openTestDatabase();
});
afterAll(async () => {
    await database.close();
});
beforeEach(async () => {
    await resetDatabase(database);
    now = Date.UTC(2026, 11, 21);
    store = new IdentityStore(database.db, () => now);
});

/** A guest with a session, like a first visit. */
const newGuest = async () => {
    const user = await store.createGuest();
    const { token } = await store.startSession(user.userId);
    return { user, token };
};

describe('guests and sessions', () => {
    it('creates a guest with a random two-word nickname and no username', async () => {
        const user = await store.createGuest();
        expect(user.nickname).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
        expect(user.username).toBeNull();
    });

    it('finds the user behind a session token', async () => {
        const { user, token } = await newGuest();
        expect((await store.findSession(token))?.user).toEqual(user);
    });

    it('does not find unknown or ended sessions', async () => {
        const { token } = await newGuest();
        expect(await store.findSession('not-a-real-token')).toBeNull();
        await store.endSession(token);
        expect(await store.findSession(token)).toBeNull();
    });

    it('gives every session its own token', async () => {
        const { user } = await newGuest();
        const a = await store.startSession(user.userId);
        const b = await store.startSession(user.userId);
        expect(a.token).not.toBe(b.token);
        expect(a.token.length).toBeGreaterThanOrEqual(43); // 32 random bytes
    });

    it('expires a session a year after the last visit', async () => {
        const { token } = await newGuest();
        now += SESSION_TTL_MS - 1;
        expect(await store.findSession(token)).not.toBeNull();
        now += SESSION_TTL_MS - 1; // the visit above pushed the expiry back
        expect(await store.findSession(token)).not.toBeNull();
        now += SESSION_TTL_MS;
        expect(await store.findSession(token)).toBeNull();
    });

    it('extends the expiry at most once a day', async () => {
        const { token } = await newGuest();
        const first = (await store.findSession(token))!.expiresAt.getTime();
        now += DAY_MS / 2;
        expect((await store.findSession(token))!.expiresAt.getTime()).toBe(first);
        now += DAY_MS;
        expect((await store.findSession(token))!.expiresAt.getTime()).toBe(now + SESSION_TTL_MS);
    });
});

describe('signing up', () => {
    it('turns the guest into an account, keeping its user id', async () => {
        const { user } = await newGuest();
        const result = await store.signUp(user.userId, 'Alice', 'correct horse');
        expect(result).toEqual({
            ok: true,
            user: { userId: user.userId, nickname: 'Alice', username: 'Alice' },
        });
    });

    it('refuses a username that is taken, whatever its case', async () => {
        const a = await newGuest();
        const b = await newGuest();
        await store.signUp(a.user.userId, 'Alice', 'correct horse');
        expect(await store.signUp(b.user.userId, 'aLiCe', 'other password')).toEqual({
            ok: false,
            error: 'username_taken',
        });
    });

    it('refuses to sign up twice', async () => {
        const { user } = await newGuest();
        await store.signUp(user.userId, 'Alice', 'correct horse');
        expect(await store.signUp(user.userId, 'Alice2', 'correct horse')).toEqual({
            ok: false,
            error: 'already_registered',
        });
    });

    it('stores a hash, never the password', async () => {
        const { user } = await newGuest();
        await store.signUp(user.userId, 'Alice', 'correct horse');
        const rows = await database.db.query.users.findMany();
        expect(rows[0]?.passwordHash).toMatch(/^\$argon2id\$/);
        expect(JSON.stringify(rows)).not.toContain('correct horse');
    });
});

describe('logging in', () => {
    beforeEach(async () => {
        const { user } = await newGuest();
        await store.signUp(user.userId, 'Alice', 'correct horse');
    });

    it('accepts the right password, with the username in any case', async () => {
        expect((await store.logIn('alice', 'correct horse'))?.username).toBe('Alice');
    });

    it('rejects a wrong password or an unknown username', async () => {
        expect(await store.logIn('Alice', 'wrong horse')).toBeNull();
        expect(await store.logIn('Nobody', 'correct horse')).toBeNull();
    });

    it('never logs in to a guest', async () => {
        const guest = await store.createGuest();
        expect(await store.logIn(guest.nickname, '')).toBeNull();
    });
});
