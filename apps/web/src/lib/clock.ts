/**
 * The server's clock. Real-time games (Quill Thrill's countdown and time limit) use server
 * timestamps, and a player's device clock can be seconds off, so every room snapshot carries the
 * server's time and we keep the difference. Network delay makes this a little behind, which is fine.
 */
let offsetMs = 0;

export function noteServerTime(serverTime: number): void {
    offsetMs = serverTime - Date.now();
}

export function serverNow(): number {
    return Date.now() + offsetMs;
}
