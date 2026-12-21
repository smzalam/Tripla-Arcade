import { puzzleNumber } from '@tripla/engine';
import type { RoomView } from '@tripla/protocol';
import type { Room } from './RoomManager';

/** The snapshot of a room that is sent to clients (a copy, so later changes don't leak into it). */
export const toRoomView = (room: Room): RoomView => ({
    code: room.code,
    gameType: room.gameType,
    status: room.status,
    players: room.players.map((p) => ({
        userId: p.userId,
        nickname: p.nickname,
        seat: p.seat,
        connected: p.connected,
        reconnectBy: p.reconnectBy,
        wantsRematch: p.wantsRematch,
        attempt: p.attempt,
    })),
    game: room.game,
    forfeitedBy: room.forfeitedBy,
    mode: room.mode,
    settings: room.settings,
    daily: room.daily
        ? { date: room.daily.date, number: puzzleNumber(room.daily.date), counts: room.daily.counts, reason: room.daily.reason }
        : null,
    turnDeadline: room.turnDeadline,
    timeouts: { ...room.timeouts },
    serverTime: Date.now(),
});
