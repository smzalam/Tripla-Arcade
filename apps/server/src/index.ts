// New game server. Built in Phase 3 (Express + Socket.IO).
// The legacy server in /server keeps running until this one reaches parity.
import { ENGINE_NAME } from '@tripla/engine';

console.log(`@tripla/server placeholder: engine "${ENGINE_NAME}" linked, PORT=${process.env.PORT ?? '(unset)'}`);
