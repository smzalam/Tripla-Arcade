import { createServer, type Server as HttpServer } from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type { Config } from './config';
import { InMemorySessionStore, type SessionStore } from './identity/sessions';
import type { Logger } from './logger';
import { RoomManager } from './rooms/RoomManager';
import { toRoomView } from './rooms/view';
import { type GameServer, attachSocketHandlers, roomChannel } from './sockets/handlers';

export interface App {
    readonly httpServer: HttpServer;
    readonly io: GameServer;
    readonly rooms: RoomManager;
    readonly sessions: SessionStore;
    /** Stops accepting connections, closes every room and frees resources. */
    close(): Promise<void>;
}

/** Builds the whole server without starting it, so tests can run it on a random port. */
export const createApp = ({ config, logger }: { config: Config; logger: Logger }): App => {
    const corsOptions = { origin: [...config.allowedOrigins], credentials: true };

    /* ------------------------------- HTTP ------------------------------- */
    const app = express();
    app.disable('x-powered-by');
    app.use(cors(corsOptions));
    app.use(express.json());

    const httpServer = createServer(app);

    /* ----------------------------- Socket.IO ---------------------------- */
    const io: GameServer = new Server(httpServer, { cors: corsOptions });

    const rooms = new RoomManager({
        reconnectGraceMs: config.reconnectGraceMs,
        idleRoomMs: config.idleRoomMs,
        onChange: (room) => io.to(roomChannel(room.code)).emit('room:update', toRoomView(room)),
        onClose: (code, reason) => {
            io.to(roomChannel(code)).emit('room:closed', { code, reason });
            io.in(roomChannel(code)).socketsLeave(roomChannel(code));
            logger.info({ room: code, reason }, 'room closed');
        },
    });
    const sessions = new InMemorySessionStore();
    attachSocketHandlers(io, { rooms, sessions, logger });

    /* ------------------------------ Routes ------------------------------ */
    // For the host's health check and uptime monitors.
    app.get('/health', (_req, res) => {
        res.json({ status: 'ok', uptimeSeconds: Math.round(process.uptime()), rooms: rooms.size });
    });

    // Development only: see every live room in the browser.
    if (config.nodeEnv !== 'production') {
        app.get('/debug/rooms', (_req, res) => {
            res.json(rooms.list().map(toRoomView));
        });
    }

    /* ---------------------------- Housekeeping --------------------------- */
    const sweeper = setInterval(() => rooms.sweep(), config.sweepIntervalMs);
    sweeper.unref();

    return {
        httpServer,
        io,
        rooms,
        sessions,
        close: async () => {
            clearInterval(sweeper);
            rooms.closeAll('server_shutdown');
            await io.close(); // also closes httpServer
        },
    };
};
