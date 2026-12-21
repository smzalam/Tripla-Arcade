import { hash, verify } from '@node-rs/argon2';

// argon2id with OWASP's recommended minimum settings (19 MiB memory, 2 passes).
// The settings are stored inside each hash, so they can be raised later without
// breaking existing passwords.
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (password: string): Promise<string> => hash(password, OPTIONS);

export const verifyPassword = async (passwordHash: string, password: string): Promise<boolean> => {
    try {
        return await verify(passwordHash, password);
    } catch {
        return false; // a malformed stored hash never matches
    }
};

/**
 * A real hash of a password nobody has. Checking a login for an unknown username against
 * it takes as long as a real check, so response times don't reveal which usernames exist.
 */
let dummyHash: Promise<string> | undefined;
export const dummyPasswordHash = (): Promise<string> =>
    (dummyHash ??= hashPassword('not-a-real-password-just-for-timing'));
