import { getDailyPuzzle, isPuzzleDate, isValidTimeZone } from '@tripla/engine';
import { type ApiResult, type AuthErrorCode, NICKNAME_PATTERN } from '@tripla/protocol';
import express, { type ErrorRequestHandler, type Request, type Response } from 'express';
import { z } from 'zod';
import type { Config } from '../config';
import { type DailyService, isDayOver } from '../daily/DailyService';
import type { IdentityStore } from '../identity/IdentityStore';
import { readSessionToken } from '../identity/sessionCookie';
import type { Logger } from '../logger';
import type { RoomManager } from '../rooms/RoomManager';

const STATUS: Partial<Record<AuthErrorCode, number>> = {
    bad_request: 400,
    not_signed_in: 401,
    forbidden_origin: 403,
    in_room: 409,
    server_error: 500,
};

const ok = <T>(res: Response, data: T) => res.json({ ok: true, data } satisfies ApiResult<T>);
const fail = (res: Response, error: AuthErrorCode) =>
    res.status(STATUS[error] ?? 400).json({ ok: false, error } satisfies ApiResult<never>);

const NicknameBody = z.object({ nickname: z.string().trim().regex(NICKNAME_PATTERN) });

interface Deps {
    config: Config;
    identity: IdentityStore;
    daily: DailyService;
    rooms: RoomManager;
    logger: Logger;
}

const timeZoneOf = (req: Request): string | undefined => {
    const tz = req.query.tz;
    return isValidTimeZone(tz) ? tz : undefined;
};

/** The routes about "me and the daily puzzle": /daily, /leaderboard and /me (see @tripla/protocol). */
export const createPlayerRouter = ({ config, identity, daily, rooms, logger }: Deps) => {
    const router = express.Router();

    // Same rule as /auth: only our own web app may use the cookie here.
    router.use((req, res, next) => {
        const origin = req.get('origin');
        if (origin && !config.allowedOrigins.includes(origin)) return void fail(res, 'forbidden_origin');
        next();
    });
    router.use(express.json({ limit: '1kb' }));

    /** The signed-in user (from the cookie), or a 401. */
    const signedIn = async (req: Request, res: Response) => {
        const token = readSessionToken(req.headers.cookie);
        const session = token ? await identity.findSession(token) : null;
        if (!session) fail(res, 'not_signed_in');
        return session?.user ?? null;
    };

    router.get('/daily', async (req, res) => {
        const user = await signedIn(req, res);
        if (!user) return;
        await daily.loadUser(user.userId, timeZoneOf(req));
        const date = daily.puzzleDate(user.userId);
        const progress = daily.progress(user.userId, date);
        const [stats, history] = await Promise.all([daily.stats(user.userId, date), daily.history(user.userId, date)]);
        ok(res, { puzzle: getDailyPuzzle(date), progress, dayOver: isDayOver(progress), stats, history });
    });

    router.get('/leaderboard', async (req, res) => {
        const user = await signedIn(req, res);
        if (!user) return;
        await daily.loadUser(user.userId, timeZoneOf(req));
        const date = isPuzzleDate(req.query.date) ? req.query.date : daily.puzzleDate(user.userId);
        const offset = Math.max(0, Math.min(1_000_000, Number.parseInt(String(req.query.offset ?? '0'), 10) || 0));
        ok(res, await daily.leaderboard(date, offset, user.userId));
    });

    router.post('/me/nickname', async (req, res) => {
        const body = NicknameBody.safeParse(req.body);
        if (!body.success) return void fail(res, 'bad_request');
        const user = await signedIn(req, res);
        if (!user) return;
        // Like signing up: the room shows the name you had when you joined, so finish the game first.
        if (rooms.roomOf(user.userId)) return void fail(res, 'in_room');
        const updated = await identity.setNickname(user.userId, body.data.nickname);
        if (!updated) return void fail(res, 'not_signed_in');
        logger.info({ userId: user.userId }, 'nickname changed');
        ok(res, updated);
    });

    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- Express spots error handlers by their 4 parameters
    const onError: ErrorRequestHandler = (err: { type?: string }, _req, res, _next) => {
        if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return void fail(res, 'bad_request');
        logger.error({ err }, 'request failed');
        fail(res, 'server_error');
    };
    router.use(onError);

    return router;
};
