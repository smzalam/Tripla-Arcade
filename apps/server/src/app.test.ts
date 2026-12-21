// Integration tests: the real server on a random port, with real Socket.IO clients.
import type { AddressInfo } from 'node:net';
import type {
    ClientToServerEvents,
    RoomView,
    ServerToClientEvents,
    SessionInfo,
} from '@tripla/protocol';
import { io as connect, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { type App, createApp } from './app';
import type { Config } from './config';
import { createLogger } from './logger';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const GRACE_MS = 300;
const ALLOWED_ORIGIN = 'http://allowed.test';

let app: App;
let url: string;
const sockets: ClientSocket[] = [];

beforeEach(async () => {
    const config: Config = {
        nodeEnv: 'test',
        port: 0,
        allowedOrigins: [ALLOWED_ORIGIN],
        logLevel: 'silent',
        reconnectGraceMs: GRACE_MS,
        idleRoomMs: 60_000,
        sweepIntervalMs: 60_000,
    };
    app = createApp({ config, logger: createLogger(config) });
    await new Promise<void>((resolve) => app.httpServer.listen(0, resolve));
    url = `http://localhost:${(app.httpServer.address() as AddressInfo).port}`;
});

afterEach(async () => {
    for (const socket of sockets.splice(0)) socket.disconnect();
    await app.close();
});

/* --------------------------------- Helpers -------------------------------- */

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

/** Connects a client (optionally as an existing session) and waits for its welcome. */
const connectClient = async (sessionId?: string) => {
    const socket: ClientSocket = connect(url, {
        auth: sessionId ? { sessionId } : {},
        transports: ['websocket'],
        forceNew: true,
        reconnection: false,
    });
    sockets.push(socket);
    const welcome = await new Promise<{ session: SessionInfo; room: RoomView | null }>((resolve, reject) => {
        socket.once('welcome', resolve);
        socket.once('connect_error', reject);
    });
    return { socket, ...welcome };
};

const seatOf = (room: RoomView, userId: string) => room.players.find((p) => p.userId === userId)?.seat;

/** Alice creates a room, Bob joins: a game in progress. */
const startGame = async () => {
    const alice = await connectClient();
    const bob = await connectClient();

    const created = await alice.socket.emitWithAck('room:create', { gameType: 'tic-tac-toe' });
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

describe('sessions', () => {
    it('gives each new client a guest identity', async () => {
        const { session } = await connectClient();
        expect(session.sessionId).toBeTruthy();
        expect(session.userId).toBeTruthy();
        expect(session.nickname).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
    });

    it('keeps the same identity when reconnecting with the session id', async () => {
        const first = await connectClient();
        first.socket.disconnect();
        const second = await connectClient(first.session.sessionId);
        expect(second.session).toEqual(first.session);
    });

    it('starts a new identity for an unknown session id', async () => {
        const { session } = await connectClient('made-up');
        expect(session.sessionId).not.toBe('made-up');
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
            expect(seatOf(room, alice.session.userId)).toBe(0);
            expect(room.players.map((p) => p.nickname).sort()).toEqual(
                [alice.session.nickname, bob.session.nickname].sort(),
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

        expect(seatOf(room, alice.session.userId)).toBe(1);
        expect(seatOf(room, bob.session.userId)).toBe(0);
        expect(room.game?.history).toEqual([]);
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
        const reply = await socket.emitWithAck('room:create', { gameType: 'tic-tac-toe' });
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
        const bobView = dropped.players.find((p) => p.userId === bob.session.userId);
        expect(bobView?.connected).toBe(false);
        expect(bobView?.reconnectBy).toBeGreaterThan(Date.now());

        const aliceSeesReturn = nextUpdate(alice.socket, (r) => r.players.every((p) => p.connected));
        const back = await connectClient(bob.session.sessionId);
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
        const late = await connectClient(bob.session.sessionId);
        expect(late.session.userId).toBe(bob.session.userId);
        expect(late.room).toBeNull();
    });

    it('tells the other tabs when a user leaves their room', async () => {
        const { alice } = await startGame();
        const aliceTab2 = await connectClient(alice.session.sessionId);
        const tab2Told = new Promise((resolve) => aliceTab2.socket.once('room:left', resolve));

        await alice.socket.emitWithAck('room:leave');
        expect(await tab2Told).toEqual({ code: aliceTab2.room?.code });
    });

    it('a second tab follows the room, and closing one tab is not a disconnect', async () => {
        const { alice, bob } = await startGame();
        const aliceTab2 = await connectClient(alice.session.sessionId);
        expect(aliceTab2.room?.status).toBe('playing');

        // A move made from Alice's first tab shows up in her second tab.
        const tab2SeesMove = nextUpdate(aliceTab2.socket, (r) => (r.game?.history.length ?? 0) === 1);
        await alice.socket.emitWithAck('game:move', { move: { x: 0, y: 0 } });
        await tab2SeesMove;

        // Closing one of Alice's tabs leaves her connected.
        alice.socket.disconnect();
        await new Promise((resolve) => setTimeout(resolve, 50));
        const room = app.rooms.roomOf(alice.session.userId);
        expect(room?.players.find((p) => p.userId === alice.session.userId)?.connected).toBe(true);
        expect(bob.socket.connected).toBe(true);
    });

    it('tells players when the server closes their room', async () => {
        const { alice } = await startGame();
        const closed = new Promise((resolve) => alice.socket.once('room:closed', resolve));
        app.rooms.closeAll('server_shutdown');
        expect(await closed).toMatchObject({ reason: 'server_shutdown' });
    });
});
