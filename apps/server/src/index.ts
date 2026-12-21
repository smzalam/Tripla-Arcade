// New game server. Built in Phase 3 (Express + Socket.IO).
// The legacy server in /server keeps running until this one reaches parity.
import { ticTacToe } from '@tripla/engine';

console.log(
    `@tripla/server placeholder: engine linked (game "${ticTacToe.type}"), PORT=${process.env.PORT ?? '(unset)'}`,
);
