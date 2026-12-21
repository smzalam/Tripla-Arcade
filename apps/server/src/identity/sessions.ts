import { randomBytes, randomUUID } from 'node:crypto';
import { randomNickname } from './nicknames';

export interface Session {
    /** Secret the client keeps and sends back to reconnect as the same person. */
    readonly sessionId: string;
    /** Public id, safe to share with other players. */
    readonly userId: string;
    readonly nickname: string;
}

/**
 * Where sessions live. Kept behind an interface so Phase 5 can swap the
 * in-memory version for one backed by Postgres without touching callers.
 */
export interface SessionStore {
    find(sessionId: string): Session | undefined;
    create(): Session;
}

/** Sessions in memory: they vanish on restart, and the client is then simply given a new one. */
export class InMemorySessionStore implements SessionStore {
    private readonly sessions = new Map<string, Session>();

    find(sessionId: string): Session | undefined {
        return this.sessions.get(sessionId);
    }

    create(): Session {
        const session: Session = {
            sessionId: randomBytes(24).toString('base64url'),
            userId: randomUUID(),
            nickname: randomNickname(),
        };
        this.sessions.set(session.sessionId, session);
        return session;
    }

    get size(): number {
        return this.sessions.size;
    }
}
