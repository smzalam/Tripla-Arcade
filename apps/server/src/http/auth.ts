import {
    type ApiResult,
    type AuthErrorCode,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    USERNAME_PATTERN,
} from '@tripla/protocol';
import express, { type ErrorRequestHandler, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { Config, RateLimit } from '../config';
import type { IdentityStore } from '../identity/IdentityStore';
import { clearSessionCookie, readSessionToken, setSessionCookie } from '../identity/sessionCookie';
import type { Logger } from '../logger';
import type { RoomManager } from '../rooms/RoomManager';

const CredentialsBody = z.object({
    username: z.string().regex(USERNAME_PATTERN),
    password: z.string().min(PASSWORD_MIN_LENGTH).max(PASSWORD_MAX_LENGTH),
});

const STATUS: Record<AuthErrorCode, number> = {
    bad_request: 400,
    not_signed_in: 401,
    invalid_credentials: 401,
    forbidden_origin: 403,
    username_taken: 409,
    already_registered: 409,
    in_room: 409,
    rate_limited: 429,
    server_error: 500,
};

const ok = <T>(res: Response, data: T) => res.json({ ok: true, data } satisfies ApiResult<T>);
const fail = (res: Response, error: AuthErrorCode) =>
    res.status(STATUS[error]).json({ ok: false, error } satisfies ApiResult<never>);

interface Deps {
    config: Config;
    identity: IdentityStore;
    rooms: RoomManager;
    logger: Logger;
}

/** The /auth routes (see the list in @tripla/protocol). */
export const createAuthRouter = ({ config, identity, rooms, logger }: Deps) => {
    const router = express.Router();
    const secure = config.nodeEnv === 'production';

    const limiter = ({ windowMs, limit }: RateLimit, skipSuccessfulRequests: boolean) =>
        rateLimit({
            windowMs,
            limit,
            skipSuccessfulRequests,
            standardHeaders: 'draft-8',
            legacyHeaders: false,
            handler: (_req, res) => fail(res, 'rate_limited'),
        });
    // Only failed sign-ups/logins count, so password guessing is slowed but real players aren't.
    const authLimiter = limiter(config.authRateLimit, true);
    const sessionLimiter = limiter(config.sessionRateLimit, false);

    // The browser attaches the cookie to requests from any site, so only our own web app is
    // allowed to use these routes. (Requests with no Origin come from non-browsers: no cookie risk.)
    router.use((req, res, next) => {
        const origin = req.get('origin');
        if (origin && !config.allowedOrigins.includes(origin)) return void fail(res, 'forbidden_origin');
        next();
    });
    router.use(express.json({ limit: '2kb' }));

    /** The caller's current session (token + user), if their cookie is valid. */
    const currentSession = async (req: Request) => {
        const token = readSessionToken(req.headers.cookie);
        const session = token ? await identity.findSession(token) : null;
        return token && session ? { token, ...session } : null;
    };

    /** Starts a fresh session for `userId` on this browser, ending the old one (new sign-in, new token). */
    const switchSession = async (res: Response, userId: string, oldToken: string | undefined) => {
        if (oldToken) await identity.endSession(oldToken);
        const { token, expiresAt } = await identity.startSession(userId);
        setSessionCookie(res, token, expiresAt, secure);
    };

    router.post('/session', sessionLimiter, async (req, res) => {
        const current = await currentSession(req);
        if (current) {
            setSessionCookie(res, current.token, current.expiresAt, secure); // keep the cookie as fresh as the session
            return void ok(res, current.user);
        }
        const user = await identity.createGuest();
        await switchSession(res, user.userId, readSessionToken(req.headers.cookie));
        logger.info({ userId: user.userId }, 'guest created');
        ok(res, user);
    });

    router.post('/signup', authLimiter, async (req, res) => {
        const body = CredentialsBody.safeParse(req.body);
        if (!body.success) return void fail(res, 'bad_request');
        const current = await currentSession(req);
        if (!current) return void fail(res, 'not_signed_in');
        if (rooms.roomOf(current.user.userId)) return void fail(res, 'in_room');

        const result = await identity.signUp(current.user.userId, body.data.username, body.data.password);
        if (!result.ok) return void fail(res, result.error === 'not_found' ? 'not_signed_in' : result.error);

        await switchSession(res, result.user.userId, current.token);
        logger.info({ userId: result.user.userId }, 'guest signed up');
        ok(res, result.user);
    });

    router.post('/login', authLimiter, async (req, res) => {
        const body = CredentialsBody.safeParse(req.body);
        // A malformed username can't belong to an account: answer like any other failed login.
        if (!body.success) return void fail(res, 'invalid_credentials');
        const current = await currentSession(req);
        if (current && rooms.roomOf(current.user.userId)) return void fail(res, 'in_room');

        const user = await identity.logIn(body.data.username, body.data.password);
        if (!user) return void fail(res, 'invalid_credentials');

        await switchSession(res, user.userId, readSessionToken(req.headers.cookie));
        logger.info({ userId: user.userId }, 'logged in');
        ok(res, user);
    });

    router.post('/logout', async (req, res) => {
        const current = await currentSession(req);
        if (current) {
            if (rooms.roomOf(current.user.userId)) return void fail(res, 'in_room');
            await identity.endSession(current.token);
        }
        clearSessionCookie(res, secure);
        ok(res, null);
    });

    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- Express spots error handlers by their 4 parameters
    const onError: ErrorRequestHandler = (err: { type?: string }, _req, res, _next) => {
        // express.json() rejects bodies that aren't valid JSON or are too big.
        if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
            return void fail(res, 'bad_request');
        }
        logger.error({ err }, 'auth request failed');
        fail(res, 'server_error');
    };
    router.use(onError);

    return router;
};
