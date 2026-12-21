// Integration tests: the real server on a random port, with real Socket.IO clients and HTTP requests.
import type { AddressInfo } from 'node:net';
import type {
    ApiResult,
    ClientToServerEvents,
    DailyResponse,
    LeaderboardResponse,
    RoomView,
    ServerToClientEvents,
    UserInfo,
} from '@tripla/protocol';
import { type TicTacToeState, dateInTimeZone, getDailyPuzzle, getGame } from '@tripla/engine';
import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { type App, createApp } from './app';
import type { Config } from './config';
import type { Database } from './db/client';
import { createLogger } from './logger';
import { openTestDatabase, resetDatabase } from './testing/database';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const GRACE_MS = 300;
const ALLOWED_ORIGIN = 'http://allowed.test';

let database: Database;
let app: App;
let url: string;
const sockets: ClientSocket[] = [];

const startApp = async (overrides: Partial<Config> = {}) => {
    const config: Config = {
        nodeEnv: 'test',
        port: 0,
        allowedOrigins: [ALLOWED_ORIGIN],
        databaseUrl: 'pglite:memory',
        trustProxy: 0,
        logLevel: 'silent',
        reconnectGraceMs: GRACE_MS,
        idleRoomMs: 60_000,
        sweepIntervalMs: 60_000,
        authRateLimit: { windowMs: 60_000, limit: 1_000 },
        sessionRateLimit: { windowMs: 60_000, limit: 1_000 },
        ...overrides,
    };
    app = createApp({ config, logger: createLogger(config), db: database.db });
    await new Promise<void>((resolve) => app.httpServer.listen(0, resolve));
    url = `http://localhost:${(app.httpServer.address() as AddressInfo).port}`;
};

beforeAll(async () => {
    database = await openTestDatabase();
});
afterAll(async () => {
    await database.close();
});

beforeEach(async () => {
    await resetDatabase(database);
    await startApp();
});

afterEach(async () => {
    for (const socket of sockets.splice(0)) socket.disconnect();
    await app.close();
});

/* --------------------------------- Helpers -------------------------------- */

interface PostOptions {
    cookie?: string;
    origin?: string;
}

/**
 * POSTs to an /auth route like the web app does. `cookie` is what the browser would send;
 * the reply's `cookie` is the session cookie the server set (if it set one).
 */
const post = async <T = UserInfo>(path: string, body: unknown = {}, options: PostOptions = {}) => {
    const response = await fetch(`${url}${path}`, {
        method: 'POST',
        headers: {
            'content-type': 'application/json',
            origin: options.origin ?? ALLOWED_ORIGIN,
            ...(options.cookie ? { cookie: options.cookie } : {}),
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
    });
    const setCookie = response.headers.getSetCookie()[0];
    return {
        status: response.status,
        body: (await response.json()) as ApiResult<T>,
        setCookie,
        /** "name=value" from Set-Cookie, ready to send back. */
        cookie: setCookie?.split(';')[0],
    };
};

/** Starts a guest session over HTTP, like the web app does on page load. */
const newSession = async () => {
    const reply = await post('/auth/session');
    if (!reply.body.ok || !reply.cookie) throw new Error('no session');
    return { user: reply.body.data, cookie: reply.cookie };
};

/** Opens a socket with this cookie (no cookie: none sent). Rejects with the connect_error. */
const openSocket = (cookie?: string) => {
    const socket: ClientSocket = connect(url, {
        extraHeaders: cookie ? { cookie } : {},
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
    });
    sockets.push(socket);
    return new Promise<{ socket: ClientSocket; user: UserInfo; room: RoomView | null }>((resolve, reject) => {
        socket.once('welcome', (welcome) => resolve({ socket, ...welcome }));
        socket.once('connect_error', reject);
    });
};

/** Connects a client as a new guest, or as an existing session (another tab, a reconnect). */
const connectClient = async (cookie?: string) => {
    const sessionCookie = cookie ?? (await newSession()).cookie;
    return { ...(await openSocket(sessionCookie)), cookie: sessionCookie };
};

/** Resolves with the next room:update that matches `predicate`. Start waiting BEFORE causing it. */
const nextUpdate = (
    socket: ClientSocket,
    predicate: (room: RoomView) => boolean = () => true,
): Promise<RoomView> =>
    new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            socket.off('room:update', onUpdate);
            reject(new Error('timed out waiting for a matching room:update'));
        }, 2_000);
        const onUpdate = (room: RoomView) => {
            if (!predicate(room)) return;
            clearTimeout(timer);
            socket.off('room:update', onUpdate);
            resolve(room);
        };
        socket.on('room:update', onUpdate);
    });


const seatOf = (room: RoomView, userId: string) => room.players.find((p) => p.userId === userId)?.seat;

/** Alice creates a room, Bob joins: a game in progress. */
const startGame = async () => {
    const alice = await connectClient();
    const bob = await connectClient();

    const created = await alice.socket.emitWithAck('room:create', { mode: 'practice', gameType: 'tic-tac-toe' });
    if (!created.ok) throw new Error(`create failed: ${created.error}`);

    const aliceSeesStart = nextUpdate(alice.socket, (r) => r.status === 'playing');
    const joined = await bob.socket.emitWithAck('room:join', { code: created.data.code.toLowerCase() });
    if (!joined.ok) throw new Error(`join failed: ${joined.error}`);
    await aliceSeesStart;

    return { alice, bob, code: created.data.code };
};

/** Plays Alice-Bob-Alice-Bob-Alice so that Alice (seat 0) wins along the top row. */
const playAliceWins = async (alice: ClientSocket, bob: ClientSocket) => {
    const moves: [ClientSocket, number, number][] = [
        [alice, 0, 0],
        [bob, 0, 1],
        [alice, 1, 0],
        [bob, 1, 1],
        [alice, 2, 0],
    ];
    for (const [socket, x, y] of moves) {
        const reply = await socket.emitWithAck('game:move', { move: { x, y } });
        expect(reply).toEqual({ ok: true, data: null });
    }
};

/* ---------------------------------- Tests --------------------------------- */

describe('HTTP', () => {
    it('answers the health check', async () => {
        const response = await fetch(`${url}/health`);
        expect(response.status).toBe(200);
        expect(await response.json()).toMatchObject({ status: 'ok', rooms: 0 });
    });

    it('only allows listed origins (CORS)', async () => {
        const allowed = await fetch(`${url}/health`, { headers: { Origin: ALLOWED_ORIGIN } });
        expect(allowed.headers.get('access-control-allow-origin')).toBe(ALLOWED_ORIGIN);

        const other = await fetch(`${url}/health`, { headers: { Origin: 'http://evil.test' } });
        expect(other.headers.get('access-control-allow-origin')).toBeNull();
    });
});

describe('sessions and accounts', () => {
    const signUp = (cookie: string, username = 'Alice', password = 'correct horse') =>
        post('/auth/signup', { username, password }, { cookie });

    it('starts a guest with an httpOnly session cookie', async () => {
        const reply = await post('/auth/session');
        expect(reply.status).toBe(200);
        expect(reply.body).toEqual({
            ok: true,
            data: {
                userId: expect.any(String),
                nickname: expect.stringMatching(/^[A-Z][a-z]+ [A-Z][a-z]+$/),
                username: null,
            },
        });
        expect(reply.setCookie).toMatch(/^tripla_session=[\w-]{43};/);
        expect(reply.setCookie).toContain('HttpOnly');
        expect(reply.setCookie).toContain('SameSite=Lax');
        expect(reply.setCookie).toContain('Expires=');
    });

    it('recognises the same cookie, over HTTP and on the socket', async () => {
        const { user, cookie } = await newSession();
        expect((await post('/auth/session', {}, { cookie })).body).toEqual({ ok: true, data: user });
        expect((await openSocket(cookie)).user).toEqual(user);
    });

    it('refuses a socket without a valid session cookie', async () => {
        await expect(openSocket()).rejects.toThrow('not_signed_in');
        await expect(openSocket('tripla_session=made-up')).rejects.toThrow('not_signed_in');
    });

    it("signing up keeps the guest's user id and replaces the session token", async () => {
        const guest = await newSession();
        const reply = await signUp(guest.cookie);

        expect(reply.body).toEqual({
            ok: true,
            data: { userId: guest.user.userId, nickname: 'Alice', username: 'Alice' },
        });
        expect(reply.cookie).toBeDefined();
        expect(reply.cookie).not.toBe(guest.cookie);
        await expect(openSocket(guest.cookie)).rejects.toThrow('not_signed_in');
        expect((await openSocket(reply.cookie)).user.username).toBe('Alice');
    });

    it('explains refused sign-ups', async () => {
        const { cookie } = await newSession();
        const other = await newSession();
        const account = (await signUp(other.cookie)).cookie!;

        expect(await post('/auth/signup', { username: 'Bob', password: 'correct horse' })).toMatchObject({
            status: 401,
            body: { ok: false, error: 'not_signed_in' },
        });
        expect(await signUp(cookie, 'no spaces!')).toMatchObject({ status: 400, body: { error: 'bad_request' } });
        expect(await signUp(cookie, 'Bob', 'short')).toMatchObject({ status: 400, body: { error: 'bad_request' } });
        expect(await post('/auth/signup', '{not json', { cookie })).toMatchObject({
            status: 400,
            body: { error: 'bad_request' },
        });
        expect(await signUp(cookie, 'ALICE')).toMatchObject({ status: 409, body: { error: 'username_taken' } });
        expect(await signUp(account, 'Alice2')).toMatchObject({
            status: 409,
            body: { error: 'already_registered' },
        });
    });

    it('logging in switches this browser to the account', async () => {
        const alice = (await signUp((await newSession()).cookie)).body;
        if (!alice.ok) throw new Error('sign-up failed');

        const elsewhere = await newSession(); // a guest on another device
        const reply = await post('/auth/login', { username: 'alice', password: 'correct horse' }, elsewhere);

        expect(reply.body).toEqual({ ok: true, data: alice.data });
        expect((await openSocket(reply.cookie)).user.userId).toBe(alice.data.userId);
        await expect(openSocket(elsewhere.cookie)).rejects.toThrow('not_signed_in');
    });

    it('gives the same answer for a wrong password and an unknown username', async () => {
        await signUp((await newSession()).cookie);
        for (const credentials of [
            { username: 'Alice', password: 'wrong horse' },
            { username: 'Nobody', password: 'correct horse' },
            { username: '??', password: 'x' },
        ]) {
            expect(await post('/auth/login', credentials)).toMatchObject({
                status: 401,
                body: { ok: false, error: 'invalid_credentials' },
                setCookie: undefined,
            });
        }
    });

    it('logging out ends the session and clears the cookie', async () => {
        const account = (await signUp((await newSession()).cookie)).cookie!;
        const reply = await post('/auth/logout', {}, { cookie: account });

        expect(reply.body).toEqual({ ok: true, data: null });
        expect(reply.setCookie).toMatch(/^tripla_session=;.*Expires=Thu, 01 Jan 1970/);
        await expect(openSocket(account)).rejects.toThrow('not_signed_in');
        expect((await post('/auth/login', { username: 'Alice', password: 'correct horse' })).status).toBe(200);
    });

    it('will not change who you are in the middle of a room', async () => {
        const { alice } = await startGame();
        const credentials = { username: 'Alice', password: 'correct horse' };
        for (const path of ['/auth/signup', '/auth/login', '/auth/logout']) {
            expect(await post(path, credentials, { cookie: alice.cookie })).toMatchObject({
                status: 409,
                body: { error: 'in_room' },
            });
        }
    });

    it('refuses auth requests from other sites', async () => {
        const reply = await post('/auth/session', {}, { origin: 'http://evil.test' });
        expect(reply).toMatchObject({ status: 403, body: { error: 'forbidden_origin' }, setCookie: undefined });
    });

    it('slows down password guessing', async () => {
        await app.close();
        await startApp({ authRateLimit: { windowMs: 60_000, limit: 2 } });
        const guess = () => post('/auth/login', { username: 'Alice', password: 'wrong horse' });

        expect((await guess()).status).toBe(401);
        expect((await guess()).status).toBe(401);
        expect(await guess()).toMatchObject({ status: 429, body: { error: 'rate_limited' } });
    });
});

describe('a full game', () => {
    it('creates, joins, plays to a win, and tells both players', async () => {
        const { alice, bob, code } = await startGame();
        expect(code).toMatch(/^[A-Z2-9]{6}$/);

        const aliceSeesEnd = nextUpdate(alice.socket, (r) => r.status === 'finished');
        const bobSeesEnd = nextUpdate(bob.socket, (r) => r.status === 'finished');
        await playAliceWins(alice.socket, bob.socket);

        for (const room of await Promise.all([aliceSeesEnd, bobSeesEnd])) {
            expect(room.game?.result).toMatchObject({ status: 'won', winner: 0 });
            expect(seatOf(room, alice.user.userId)).toBe(0);
            expect(room.players.map((p) => p.nickname).sort()).toEqual(
                [alice.user.nickname, bob.user.nickname].sort(),
            );
        }
    });

    it('starts a rematch with seats swapped once both ask', async () => {
        const { alice, bob } = await startGame();
        await playAliceWins(alice.socket, bob.socket);

        expect(await alice.socket.emitWithAck('game:rematch')).toEqual({ ok: true, data: null });
        const restarted = nextUpdate(alice.socket, (r) => r.status === 'playing');
        await bob.socket.emitWithAck('game:rematch');
        const room = await restarted;

        expect(seatOf(room, alice.user.userId)).toBe(1);
        expect(seatOf(room, bob.user.userId)).toBe(0);
        expect((room.game as TicTacToeState | null)?.history).toEqual([]);
    });
});

describe('refusals', () => {
    it('explains every kind of refused request', async () => {
        const { alice, bob, code } = await startGame();
        const carol = await connectClient();

        expect(await bob.socket.emitWithAck('game:move', { move: { x: 0, y: 0 } })).toEqual({
            ok: false,
            error: 'not_your_turn',
        });
        expect(await alice.socket.emitWithAck('game:move', { move: { x: 7, y: 7 } })).toEqual({
            ok: false,
            error: 'invalid_cell',
        });
        expect(await carol.socket.emitWithAck('room:join', { code })).toEqual({ ok: false, error: 'room_full' });
        expect(await carol.socket.emitWithAck('room:join', { code: 'ZZZZZZ' })).toEqual({
            ok: false,
            error: 'room_not_found',
        });
        expect(await carol.socket.emitWithAck('game:move', { move: { x: 0, y: 0 } })).toEqual({
            ok: false,
            error: 'not_in_room',
        });
        expect(await carol.socket.emitWithAck('game:rematch')).toEqual({ ok: false, error: 'not_in_room' });
    });

    it('rejects malformed payloads', async () => {
        const { socket } = await connectClient();
        const send = socket.emitWithAck.bind(socket) as (event: string, payload: unknown) => Promise<unknown>;

        expect(await send('room:create', { gameType: 'chess' })).toEqual({ ok: false, error: 'bad_request' });
        expect(await send('room:create', null)).toEqual({ ok: false, error: 'bad_request' });
        expect(await send('room:join', { code: 42 })).toEqual({ ok: false, error: 'bad_request' });
        expect(await send('room:join', { code: 'X'.repeat(500) })).toEqual({ ok: false, error: 'bad_request' });
    });

    it('survives a request sent without a reply callback', async () => {
        const { socket } = await connectClient();
        (socket as unknown as { emit(event: string, payload: unknown): void }).emit('room:create', {
            gameType: 'tic-tac-toe',
        });
        // The server is still fine and answering.
        const reply = await socket.emitWithAck('room:create', { mode: 'practice', gameType: 'tic-tac-toe' });
        expect(reply.ok).toBe(true);
    });
});

describe('leaving and disconnecting', () => {
    it('leaving mid-game forfeits it', async () => {
        const { alice, bob } = await startGame();
        const bobSeesForfeit = nextUpdate(bob.socket, (r) => r.status === 'finished');

        expect(await alice.socket.emitWithAck('room:leave')).toEqual({ ok: true, data: null });
        const room = await bobSeesForfeit;

        expect(room.forfeitedBy).toBe(0);
        expect(room.game?.result).toEqual({ status: 'won', winner: 1, line: null });
        expect(room.players).toHaveLength(1);
    });

    it('a player who reconnects in time carries on playing', async () => {
        const { alice, bob, code } = await startGame();

        const aliceSeesDrop = nextUpdate(alice.socket, (r) => r.players.some((p) => !p.connected));
        bob.socket.disconnect();
        const dropped = await aliceSeesDrop;
        const bobView = dropped.players.find((p) => p.userId === bob.user.userId);
        expect(bobView?.connected).toBe(false);
        expect(bobView?.reconnectBy).toBeGreaterThan(Date.now());

        const aliceSeesReturn = nextUpdate(alice.socket, (r) => r.players.every((p) => p.connected));
        const back = await connectClient(bob.cookie);
        await aliceSeesReturn;

        expect(back.room?.code).toBe(code); // Bob is put straight back into his room
        await alice.socket.emitWithAck('game:move', { move: { x: 0, y: 0 } });
        expect(await back.socket.emitWithAck('game:move', { move: { x: 1, y: 1 } })).toEqual({
            ok: true,
            data: null,
        });
    });

    it('a player who does not come back in time forfeits', async () => {
        const { alice, bob } = await startGame();
        const aliceSeesForfeit = nextUpdate(alice.socket, (r) => r.status === 'finished');
        bob.socket.disconnect();

        const room = await aliceSeesForfeit;
        expect(room.forfeitedBy).toBe(1);
        expect(room.game?.result).toMatchObject({ status: 'won', winner: 0 });

        // When Bob finally comes back, the welcome tells him he has no room any more.
        const late = await connectClient(bob.cookie);
        expect(late.user.userId).toBe(bob.user.userId);
        expect(late.room).toBeNull();
    });

    it('tells the other tabs when a user leaves their room', async () => {
        const { alice } = await startGame();
        const aliceTab2 = await connectClient(alice.cookie);
        const tab2Told = new Promise((resolve) => aliceTab2.socket.once('room:left', resolve));

        await alice.socket.emitWithAck('room:leave');
        expect(await tab2Told).toEqual({ code: aliceTab2.room?.code });
    });

    it('a second tab follows the room, and closing one tab is not a disconnect', async () => {
        const { alice, bob } = await startGame();
        const aliceTab2 = await connectClient(alice.cookie);
        expect(aliceTab2.room?.status).toBe('playing');

        // A move made from Alice's first tab shows up in her second tab.
        const tab2SeesMove = nextUpdate(aliceTab2.socket, (r) => ((r.game as TicTacToeState | null)?.history.length ?? 0) === 1);
        await alice.socket.emitWithAck('game:move', { move: { x: 0, y: 0 } });
        await tab2SeesMove;

        // Closing one of Alice's tabs leaves her connected.
        alice.socket.disconnect();
        await new Promise((resolve) => setTimeout(resolve, 50));
        const room = app.rooms.roomOf(alice.user.userId);
        expect(room?.players.find((p) => p.userId === alice.user.userId)?.connected).toBe(true);
        expect(bob.socket.connected).toBe(true);
    });

    it('tells players when the server closes their room', async () => {
        const { alice } = await startGame();
        const closed = new Promise((resolve) => alice.socket.once('room:closed', resolve));
        app.rooms.closeAll('server_shutdown');
        expect(await closed).toMatchObject({ reason: 'server_shutdown' });
    });
});

describe('the daily puzzle', () => {
    const get = async <T>(path: string, cookie: string) => {
        const response = await fetch(`${url}${path}`, { headers: { cookie, origin: ALLOWED_ORIGIN } });
        return { status: response.status, body: (await response.json()) as ApiResult<T> };
    };

    /** Plays the room's game with legal moves until it ends (turn-based games only). */
    const playOut = async (room: RoomView, players: { socket: ClientSocket; user: UserInfo }[]) => {
        let current = room;
        while (current.game && current.game.result.status === 'playing') {
            const game = current.game;
            const seat = game.turn;
            const player = players.find((p) => seatOf(current, p.user.userId) === seat);
            if (!player) throw new Error('no player for seat');
            const [move] = getGame(current.gameType).getValidMoves(game, seat);
            const before = JSON.stringify(game);
            const update = nextUpdate(player.socket, (r) => JSON.stringify(r.game) !== before);
            const reply = await player.socket.emitWithAck('game:move', { move });
            expect(reply).toEqual({ ok: true, data: null });
            current = await update;
        }
        return current;
    };

    it('GET /daily gives today’s puzzle, your progress, stats and history', async () => {
        const { cookie } = await newSession();
        const reply = await get<DailyResponse>('/daily?tz=Asia/Tokyo', cookie);
        expect(reply.status).toBe(200);
        if (!reply.body.ok) throw new Error('not ok');
        const today = dateInTimeZone(Date.now(), 'Asia/Tokyo');
        expect(reply.body.data.puzzle).toEqual(getDailyPuzzle(today));
        expect(reply.body.data.progress).toMatchObject({ date: today, attemptsUsed: 0, wonAtAttempt: null });
        expect(reply.body.data.dayOver).toBe(false);
        expect(reply.body.data.stats.daysPlayed).toBe(0);
        expect(reply.body.data.history.length).toBeGreaterThan(0);
    });

    it('GET /daily needs a session', async () => {
        const response = await fetch(`${url}/daily`);
        expect(response.status).toBe(401);
    });

    it('a daily room plays today’s game, counts, and updates progress and the leaderboard', async () => {
        const alice = await connectClient();
        const bob = await connectClient();
        const created = await alice.socket.emitWithAck('room:create', { mode: 'daily' });
        if (!created.ok) throw new Error(created.error);
        const today = dateInTimeZone(Date.now(), 'UTC');
        expect(created.data.gameType).toBe(getDailyPuzzle(today).game.gameType);

        const started = nextUpdate(alice.socket, (r) => r.status === 'playing');
        await bob.socket.emitWithAck('room:join', { code: created.data.code });
        const room = await started;
        expect(room.daily).toMatchObject({ date: today, counts: true, reason: null });
        expect(room.players.map((p) => p.attempt)).toEqual([1, 1]);

        if (getGame(room.gameType).realTime) return; // the typing race can't be played out quickly here
        const finished = await playOut(room, [alice, bob]);
        expect(finished.status).toBe('finished');

        const progress = await get<DailyResponse>('/daily', alice.cookie);
        if (!progress.body.ok) throw new Error('not ok');
        expect(progress.body.data.progress.attemptsUsed).toBe(1);

        const result = finished.game?.result;
        if (result?.status === 'won') {
            const winner = finished.players.find((p) => p.seat === result.winner);
            const board = await get<LeaderboardResponse>('/leaderboard', alice.cookie);
            if (!board.body.ok) throw new Error('not ok');
            expect(board.body.data.entries.map((e) => e.userId)).toEqual([winner?.userId]);
        }
    });

    it('checks settings and power-up payloads', async () => {
        const { socket } = await connectClient();
        const send = (event: string, payload: unknown) =>
            (socket as unknown as { emitWithAck(e: string, p: unknown): Promise<unknown> }).emitWithAck(event, payload);
        expect(await send('room:create', { mode: 'practice', gameType: 'tic-tac-toe', settings: { turnSeconds: 7, mapId: null } })).toEqual({
            ok: false,
            error: 'bad_request',
        });
        expect(await send('room:settings', { settings: { turnSeconds: 15 } })).toEqual({ ok: false, error: 'bad_request' });
        expect(await send('game:powerup', { target: { x: 'a', y: 1 } })).toEqual({ ok: false, error: 'bad_request' });
        expect(await send('game:powerup', { target: null })).toEqual({ ok: false, error: 'not_in_room' });
    });

    it('lets players change their display name (but not in the middle of a game)', async () => {
        const { cookie } = await newSession();
        const changed = await post('/me/nickname', { nickname: 'Captain Quack' }, { cookie });
        expect(changed.body).toMatchObject({ ok: true, data: { nickname: 'Captain Quack' } });
        expect((await post('/me/nickname', { nickname: '<script>' }, { cookie })).status).toBe(400);

        const { alice } = await startGame();
        const inRoom = await post('/me/nickname', { nickname: 'New Name' }, { cookie: alice.cookie });
        expect(inRoom.body).toEqual({ ok: false, error: 'in_room' });
    });
});
