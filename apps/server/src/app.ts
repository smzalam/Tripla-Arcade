import { createServer, type Server as HttpServer } from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type { Config } from './config';
import type { Db } from './db/client';
import { DailyService } from './daily/DailyService';
import { createAuthRouter } from './http/auth';
import { createPlayerRouter } from './http/player';
import { IdentityStore } from './identity/IdentityStore';
import type { Logger } from './logger';
import { RoomManager } from './rooms/RoomManager';
import { toRoomView } from './rooms/view';
import { type GameServer, attachSocketHandlers, roomChannel } from './sockets/handlers';

export interface App {
    readonly httpServer: HttpServer;
    readonly io: GameServer;
    readonly rooms: RoomManager;
    readonly identity: IdentityStore;
    readonly daily: DailyService;
    /** Stops accepting connections, closes every room and frees resources (not the database). */
    close(): Promise<void>;
}

interface AppDeps {
    config: Config;
    logger: Logger;
    /** An open, migrated database. The caller owns it and closes it after the app. */
    db: Db;
}

/** Builds the whole server without starting it, so tests can run it on a random port. */
export const createApp = ({ config, logger, db }: AppDeps): App => {
    // credentials: the browser may send the session cookie with requests from our own web app.
    const corsOptions = { origin: [...config.allowedOrigins], credentials: true };

    /* ------------------------------- HTTP ------------------------------- */
    const app = express();
    app.disable('x-powered-by');
    // Behind a proxy (e.g. Render), take the player's IP from X-Forwarded-For for rate limiting.
    app.set('trust proxy', config.trustProxy || false);
    app.use(cors(corsOptions));

    const httpServer = createServer(app);

    /* ----------------------------- Socket.IO ---------------------------- */
    const io: GameServer = new Server(httpServer, { cors: corsOptions });

    const daily = new DailyService(db, logger);
    const rooms = new RoomManager({
        daily,
        onCountedGameStart: (userIds, date, at) => daily.gameStarted(userIds, date, at),
        onPowerUpUsed: (userId, date) => daily.powerUpUsed(userId, date),
        onGameEnd: (game) => daily.gameEnded(game),
        reconnectGraceMs: config.reconnectGraceMs,
        idleRoomMs: config.idleRoomMs,
        onChange: (room) => io.to(roomChannel(room.code)).emit('room:update', toRoomView(room)),
        onClose: (code, reason) => {
            io.to(roomChannel(code)).emit('room:closed', { code, reason });
            io.in(roomChannel(code)).socketsLeave(roomChannel(code));
            logger.info({ room: code, reason }, 'room closed');
        },
    });
    const identity = new IdentityStore(db);
    attachSocketHandlers(io, { rooms, identity, daily, logger });

    /* ------------------------------ Routes ------------------------------ */
    // For the host's health check and uptime monitors.
    app.get('/health', (_req, res) => {
        res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()), rooms: rooms.size });
    });

    app.use('/auth', createAuthRouter({ config, identity, rooms, logger }));
    app.use(createPlayerRouter({ config, identity, daily, rooms, logger }));

    // Development only: see every live room in the browser.
    if (config.nodeEnv !== 'production') {
        app.get('/debug/rooms', (_req, res) => {
            res.json(rooms.list().map((room) => toRoomView(room)));
        });
    }

    /* ---------------------------- Housekeeping --------------------------- */
    const sweeper = setInterval(() => rooms.sweep(), config.sweepIntervalMs);
    sweeper.unref();

    return {
        httpServer,
        io,
        rooms,
        identity,
        daily,
        close: async () => {
            clearInterval(sweeper);
            rooms.closeAll('server_shutdown');
            await io.close(); // also closes httpServer
            await daily.flush(); // finish saving before the database closes
        },
    };
};
