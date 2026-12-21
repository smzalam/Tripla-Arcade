import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config';

describe('loadConfig', () => {
    it('fills in defaults', () => {
        const config = loadConfig({ ALLOWED_ORIGINS: 'http://localhost:5173' });
        expect(config.port).toBe(3001);
        expect(config.nodeEnv).toBe('development');
        expect(config.allowedOrigins).toEqual(['http://localhost:5173']);
    });

    it('splits and trims a list of origins', () => {
        const config = loadConfig({ ALLOWED_ORIGINS: 'http://localhost:5173, https://tripla.example ,' });
        expect(config.allowedOrigins).toEqual(['http://localhost:5173', 'https://tripla.example']);
    });

    it('reads PORT as a number', () => {
        expect(loadConfig({ ALLOWED_ORIGINS: 'http://a.test', PORT: '8080' }).port).toBe(8080);
    });

    it.each([
        ['ALLOWED_ORIGINS is missing', {}, /ALLOWED_ORIGINS/],
        ['ALLOWED_ORIGINS is empty', { ALLOWED_ORIGINS: ' , ' }, /at least one origin/],
        ['an origin ends with "/"', { ALLOWED_ORIGINS: 'http://localhost:5173/' }, /must not end with/],
        ['PORT is not a number', { ALLOWED_ORIGINS: 'http://a.test', PORT: 'abc' }, /PORT/],
    ])('fails clearly when %s', (_label, env, message) => {
        expect(() => loadConfig(env)).toThrow(ConfigError);
        expect(() => loadConfig(env)).toThrow(message);
    });
});
