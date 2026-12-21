import type { ApiResult } from '@tripla/protocol';
import { SERVER_URL } from './socket';

export type ApiCallResult<T> = ApiResult<T> | { ok: false; error: 'network' };

/**
 * POSTs to one of the server's /auth routes. `credentials: 'include'` lets the browser send
 * and store the httpOnly session cookie, which this code never sees.
 */
export async function postApi<T>(path: string, body: unknown = {}): Promise<ApiCallResult<T>> {
    try {
        const response = await fetch(`${SERVER_URL}${path}`, {
            method: 'POST',
            credentials: 'include',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
        });
        return (await response.json()) as ApiResult<T>;
    } catch {
        return { ok: false, error: 'network' }; // server down, offline, or not JSON
    }
}
