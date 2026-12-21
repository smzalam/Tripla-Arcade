import { type GameType, isGameType } from '@tripla/engine';
import {
    type AckResult,
    type ClientToServerEvents,
    type HandshakeAuth,
    NOT_SIGNED_IN,
    type RoomSettings,
    TURN_TIMER_CHOICES,
    type ServerToClientEvents,
    type UserInfo,
} from '@tripla/protocol';
import type { Server, Socket } from 'socket.io';
import { z } from 'zod';
import type { DailyService } from '../daily/DailyService';
import type { IdentityStore } from '../identity/IdentityStore';
import { readSessionToken } from '../identity/sessionCookie';
import type { Logger } from '../logger';
import type { RoomManager, RoomResult } from '../rooms/RoomManager';
import { normalizeRoomCode } from '../rooms/roomCodes';
import { toRoomView } from '../rooms/view';

export interface SocketData {
    user: UserInfo;
}

export type GameServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

/** Socket.IO "rooms" (broadcast channels). Not to be confused with game rooms, which use one channel each. */
export const roomChannel = (code: string) => `room:${code}`;
/** Every socket of one user (one per open tab), so they all follow the user into and out of rooms. */
export const userChannel = (userId: string) => `user:${userId}`;

// Payloads come from the network, so their shape is checked before use.
const Settings = z.object({
    turnSeconds: z.custom<RoomSettings['turnSeconds']>((v) => (TURN_TIMER_CHOICES as readonly unknown[]).includes(v)),
    mapId: z.string().max(40).nullable(),
});
const CreateRoomPayload = z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('daily'), settings: Settings.optional() }),
    z.object({ mode: z.literal('practice'), gameType: z.custom<GameType>(isGameType), settings: Settings.optional() }),
]);
const SettingsPayload = z.object({ settings: Settings });
const PowerUpPayload = z.object({ target: z.object({ x: z.number().int(), y: z.number().int() }).nullable() });
const JoinRoomPayload = z.object({ code: z.string().max(20) });
const MovePayload = z.object({ move: z.unknown() });

const BAD_REQUEST = { ok: false, error: 'bad_request' } as const;

const toAck = (result: RoomResult): AckResult => (result.ok ? { ok: true, data: null } : result);

interface Deps {
    rooms: RoomManager;
    identity: IdentityStore;
    daily: DailyService;
    logger: Logger;
}

export const attachSocketHandlers = (io: GameServer, { rooms, identity, daily, logger }: Deps): void => {
    // Identify every connection from its session cookie. Without a valid one the connection is
    // refused with NOT_SIGNED_IN, and the client calls POST /auth/session and tries again.
    io.use(async (socket, next) => {
        try {
            const token = readSessionToken(socket.handshake.headers.cookie);
            const session = token ? await identity.findSession(token) : null;
            if (!session) return next(new Error(NOT_SIGNED_IN));
            socket.data.user = session.user;
            // The room manager reads daily progress from memory: load this player's recent days now.
            const { timeZone } = (socket.handshake.auth ?? {}) as HandshakeAuth;
            await daily.loadUser(session.user.userId, typeof timeZone === 'string' ? timeZone : undefined);
            next();
        } catch (err) {
            logger.error({ err }, 'socket sign-in failed');
            next(new Error('server_error'));
        }
    });

    io.on('connection', (socket: GameSocket) => {
        const { user } = socket.data;
        const { userId } = user;
        const log = logger.child({ userId, socket: socket.id });
        log.debug('connected');

        /** Moves all of this user's sockets (tabs) from one game room's channel to another. */
        const moveUserBetweenChannels = (from: string | undefined, to: string | undefined) => {
            if (from && from !== to) io.in(userChannel(userId)).socketsLeave(roomChannel(from));
            if (to) io.in(userChannel(userId)).socketsJoin(roomChannel(to));
        };

        /**
         * Runs a request handler: ignores requests without a reply callback, and turns
         * unexpected errors into a 'server_error' reply instead of crashing the server.
         */
        const respond = (event: string, ack: unknown, handler: () => AckResult<unknown>) => {
            if (typeof ack !== 'function') {
                log.warn({ event }, 'request without an ack callback ignored');
                return;
            }
            try {
                ack(handler());
            } catch (err) {
                log.error({ err, event }, 'request failed');
                ack({ ok: false, error: 'server_error' });
            }
        };

        void socket.join(userChannel(userId));

        // If this user is already in a room (refresh, second tab, reconnect), put them back in it.
        const current = rooms.roomOf(userId);
        if (current) void socket.join(roomChannel(current.code));
        rooms.connect(userId);
        // Always tell the client where it stands, including "no room" (e.g. its reconnect time ran out).
        socket.emit('welcome', { user, room: current ? toRoomView(current) : null });

        socket.on('room:create', (payload, ack) =>
            respond('room:create', ack, () => {
                const parsed = CreateRoomPayload.safeParse(payload);
                if (!parsed.success) return BAD_REQUEST;

                const previous = rooms.roomOf(userId)?.code;
                const result = rooms.create(user, parsed.data);
                if (!result.ok) return result;

                moveUserBetweenChannels(previous, result.room.code);
                const view = toRoomView(result.room);
                socket.to(userChannel(userId)).emit('room:update', view); // the user's other tabs
                log.info({ room: view.code, gameType: view.gameType }, 'room created');
                return { ok: true, data: view };
            }),
        );

        socket.on('room:settings', (payload, ack) =>
            respond('room:settings', ack, () => {
                const parsed = SettingsPayload.safeParse(payload);
                if (!parsed.success) return BAD_REQUEST;
                const result = rooms.updateSettings(userId, parsed.data.settings);
                return result.ok ? { ok: true, data: toRoomView(result.room) } : result;
            }),
        );

        socket.on('room:join', (payload, ack) =>
            respond('room:join', ack, () => {
                const parsed = JoinRoomPayload.safeParse(payload);
                if (!parsed.success) return BAD_REQUEST;

                const previous = rooms.roomOf(userId)?.code;
                const target = rooms.get(normalizeRoomCode(parsed.data.code))?.code;
                // Join the channel first, so this user also receives the update the join triggers.
                moveUserBetweenChannels(undefined, target);
                const result = rooms.join(user, parsed.data.code);
                if (!result.ok) {
                    if (target) io.in(userChannel(userId)).socketsLeave(roomChannel(target));
                    return result;
                }
                moveUserBetweenChannels(previous, result.room.code);
                log.info({ room: result.room.code }, 'room joined');
                return { ok: true, data: toRoomView(result.room) };
            }),
        );

        socket.on('room:leave', (ack) =>
            respond('room:leave', ack, () => {
                const code = rooms.roomOf(userId)?.code;
                const result = rooms.leave(userId);
                if (result.ok && code) {
                    moveUserBetweenChannels(code, undefined);
                    socket.to(userChannel(userId)).emit('room:left', { code }); // the user's other tabs
                    log.info({ room: code }, 'room left');
                }
                return toAck(result);
            }),
        );

        socket.on('game:move', (payload, ack) =>
            respond('game:move', ack, () => {
                const parsed = MovePayload.safeParse(payload);
                if (!parsed.success) return BAD_REQUEST;
                return toAck(rooms.move(userId, parsed.data.move));
            }),
        );

        socket.on('game:rematch', (ack) =>
            respond('game:rematch', ack, () => toAck(rooms.requestRematch(userId))),
        );

        socket.on('game:powerup', (payload, ack) =>
            respond('game:powerup', ack, () => {
                const parsed = PowerUpPayload.safeParse(payload);
                if (!parsed.success) return BAD_REQUEST;
                return toAck(rooms.usePowerUp(userId, parsed.data.target));
            }),
        );

        socket.on('disconnect', (reason) => {
            log.debug({ reason }, 'disconnected');
            rooms.disconnect(userId);
        });
    });
};
