import { parseCookie } from 'cookie';
import type { CookieOptions, Response } from 'express';

export const SESSION_COOKIE = 'tripla_session';

/**
 * httpOnly: page scripts can't read it (an injected script can't steal it).
 * SameSite=Lax: other sites can't make the browser send it with their requests.
 * Secure in production: only ever sent over HTTPS.
 */
const options = (secure: boolean): CookieOptions => ({ httpOnly: true, sameSite: 'lax', secure, path: '/' });

/** The session token from a Cookie header (HTTP request or socket handshake), if any. */
export const readSessionToken = (cookieHeader: string | undefined): string | undefined =>
    cookieHeader ? parseCookie(cookieHeader)[SESSION_COOKIE] : undefined;

export const setSessionCookie = (res: Response, token: string, expiresAt: Date, secure: boolean) =>
    res.cookie(SESSION_COOKIE, token, { ...options(secure), expires: expiresAt });

export const clearSessionCookie = (res: Response, secure: boolean) =>
    res.clearCookie(SESSION_COOKIE, options(secure));
