import { createHash, randomBytes } from 'node:crypto';
import type { UserInfo } from '@tripla/protocol';
import { eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { sessions, type UserRow, users } from '../db/schema';
import { randomNickname } from './nicknames';
import { dummyPasswordHash, hashPassword, verifyPassword } from './passwords';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Sessions last a year from the last visit, so a guest's streak isn't lost to an expired cookie. */
export const SESSION_TTL_MS = 365 * DAY_MS;
/** The expiry is pushed back at most once a day, to avoid a database write on every visit. */
const REFRESH_EVERY_MS = DAY_MS;

export interface Session {
    readonly user: UserInfo;
    readonly expiresAt: Date;
}

export type SignUpResult =
    | { readonly ok: true; readonly user: UserInfo }
    | { readonly ok: false; readonly error: 'username_taken' | 'already_registered' | 'not_found' };

/** Only the token's hash is stored, so the database alone can't be used to sign in. */
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

const toUserInfo = (row: Pick<UserRow, 'id' | 'nickname' | 'username'>): UserInfo => ({
    userId: row.id,
    nickname: row.nickname,
    username: row.username,
});

const lowerUsername = (username: string) => sql`lower(${users.username}) = lower(${username})`;

/** Postgres error 23505: a unique index rejected the row (Drizzle may wrap the driver's error). */
const isUniqueViolation = (err: unknown): boolean => {
    const codeOf = (e: unknown) => (e as { code?: unknown } | null)?.code;
    return codeOf(err) === '23505' || codeOf((err as { cause?: unknown } | null)?.cause) === '23505';
};

/** Guests, accounts and their sessions, stored in the database. */
export class IdentityStore {
    constructor(
        private readonly db: Db,
        private readonly now: () => number = Date.now,
    ) {}

    /** A new guest with a random nickname. */
    async createGuest(): Promise<UserInfo> {
        const [row] = await this.db
            .insert(users)
            .values({ nickname: randomNickname() })
            .returning({ id: users.id, nickname: users.nickname, username: users.username });
        return toUserInfo(row!);
    }

    /** Signs a user in on one browser. Returns the secret token for the cookie. */
    async startSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
        const token = randomBytes(32).toString('base64url');
        const expiresAt = new Date(this.now() + SESSION_TTL_MS);
        await this.db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
        return { token, expiresAt };
    }

    /** The user behind a session token, or null if it's unknown or expired. Extends the session. */
    async findSession(token: string): Promise<Session | null> {
        const tokenHash = hashToken(token);
        const [row] = await this.db
            .select({
                id: users.id,
                nickname: users.nickname,
                username: users.username,
                expiresAt: sessions.expiresAt,
            })
            .from(sessions)
            .innerJoin(users, eq(users.id, sessions.userId))
            .where(eq(sessions.tokenHash, tokenHash));
        if (!row) return null;

        const now = this.now();
        if (row.expiresAt.getTime() <= now) {
            await this.db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
            return null;
        }

        let { expiresAt } = row;
        if (expiresAt.getTime() < now + SESSION_TTL_MS - REFRESH_EVERY_MS) {
            expiresAt = new Date(now + SESSION_TTL_MS);
            await this.db.update(sessions).set({ expiresAt }).where(eq(sessions.tokenHash, tokenHash));
        }
        return { user: toUserInfo(row), expiresAt };
    }

    async endSession(token: string): Promise<void> {
        await this.db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    }

    /**
     * Turns a guest into an account. The user id stays the same, so everything the guest
     * has done is kept. The username becomes their display name.
     */
    async signUp(userId: string, username: string, password: string): Promise<SignUpResult> {
        const [current] = await this.db
            .select({ username: users.username })
            .from(users)
            .where(eq(users.id, userId));
        if (!current) return { ok: false, error: 'not_found' };
        if (current.username !== null) return { ok: false, error: 'already_registered' };
        if (await this.usernameTaken(username)) return { ok: false, error: 'username_taken' };

        const passwordHash = await hashPassword(password);
        try {
            const [row] = await this.db
                .update(users)
                .set({ username, passwordHash, nickname: username })
                .where(eq(users.id, userId))
                .returning({ id: users.id, nickname: users.nickname, username: users.username });
            return { ok: true, user: toUserInfo(row!) };
        } catch (err) {
            // Someone else took the name between the check above and this update.
            if (isUniqueViolation(err)) return { ok: false, error: 'username_taken' };
            throw err;
        }
    }

    /** The account with this username and password, or null. Takes as long either way. */
    async logIn(username: string, password: string): Promise<UserInfo | null> {
        const [row] = await this.db
            .select({
                id: users.id,
                nickname: users.nickname,
                username: users.username,
                passwordHash: users.passwordHash,
            })
            .from(users)
            .where(lowerUsername(username));

        if (!row?.passwordHash) {
            await verifyPassword(await dummyPasswordHash(), password);
            return null;
        }
        return (await verifyPassword(row.passwordHash, password)) ? toUserInfo(row) : null;
    }

    /** Changes a user's display name. Returns the updated user, or null if there is no such user. */
    async setNickname(userId: string, nickname: string): Promise<UserInfo | null> {
        const [row] = await this.db
            .update(users)
            .set({ nickname })
            .where(eq(users.id, userId))
            .returning({ id: users.id, nickname: users.nickname, username: users.username });
        return row ? toUserInfo(row) : null;
    }

    private async usernameTaken(username: string): Promise<boolean> {
        const [row] = await this.db.select({ id: users.id }).from(users).where(lowerUsername(username));
        return row !== undefined;
    }
}
