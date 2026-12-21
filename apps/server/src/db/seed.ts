// Adds demo accounts to the local database: `pnpm --filter @tripla/server db:seed`.
// Safe to run more than once (existing accounts are left alone). Never run against production.
import { loadConfig } from '../config';
import { IdentityStore } from '../identity/IdentityStore';
import { openDatabase } from './client';

const DEMO_PASSWORD = 'password123';
const DEMO_USERNAMES = ['alice', 'bob'];

const config = loadConfig();
if (config.nodeEnv === 'production') throw new Error('Refusing to seed a production database.');

const database = openDatabase(config.databaseUrl);
await database.migrate();
const identity = new IdentityStore(database.db);

for (const username of DEMO_USERNAMES) {
    const guest = await identity.createGuest();
    const result = await identity.signUp(guest.userId, username, DEMO_PASSWORD);
    console.log(result.ok ? `created ${username} / ${DEMO_PASSWORD}` : `${username}: ${result.error}`);
}
await database.close();
