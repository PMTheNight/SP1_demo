// Shared JSON client for the Flask authentication API.
export async function authRequest(path, payload) {
    let response;
    try {
        response = await fetch(`/api/auth/${path}`, {
            method: payload === undefined ? 'GET' : 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: payload === undefined ? {} : { 'Content-Type': 'application/json' },
            ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
            signal: AbortSignal.timeout(30_000)
        });
    } catch {
        throw new Error('Unable to reach Flask. Start python app.py and open http://127.0.0.1:8000.');
    }

    let data;
    try {
        data = await response.json();
    } catch {
        throw new Error('The authentication API is unavailable. Open http://127.0.0.1:8000 with Flask running.');
    }

    if (!response.ok) {
        const error = new Error(data.error || 'Please try again.');
        error.status = response.status;
        error.retryAfter = data.retryAfter;
        throw error;
    }
    return data;
}
