/**
 * Backend URL - uses environment variable with fallback to localhost:8000
 */
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8000';

/**
 * Creates standard headers for API requests (token is optional after multi-tenancy removal).
 */
function createHeaders(token?: string): HeadersInit {
    const headers: HeadersInit = {
        'Content-Type': 'application/json',
    };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
}

/**
 * Post a login recording to the backend.
 */
export async function createEnvironmentLogin(
    token: string,
    environmentId: string,
    recording: RecordedEvent[],
) {
    try {
        return fetch(`${BACKEND_URL}/v1/environments/${environmentId}/auth_replay`, {
            method: 'POST',
            headers: createHeaders(token),
            body: JSON.stringify({
                auth_replay_json: {
                    events: recording,
                },
            }),
        }).then((res) => {
            if (!res.ok) {
                res.json().then((errorBody) =>
                    console.error('Failed to create environment login:', errorBody),
                );
                throw new Error(res.statusText);
            }

            return res.json();
        });
    } catch (error) {
        throw new Error(`Error creating evaluation: ${error}`);
    }
}

export interface AuthReplayJson {
    events: RecordedEvent[];
}

export interface EnvironmentLogin {
    auth_replay_json: AuthReplayJson;
}

/**
 * Get the login recording from the backend.
 */
export async function getEnvironmentLogin(token: string, environmentId: string) {
    if (!environmentId) {
        throw new Error('No environmentId');
    }

    try {
        return fetch(`${BACKEND_URL}/v1/environments/${environmentId}/auth_replay`, {
            method: 'GET',
            headers: createHeaders(token),
        }).then((res) => {
            if (!res.ok) {
                res.json().then((errorBody) =>
                    console.error('Failed to get environment login:', errorBody),
                );
                throw new Error(res.statusText);
            }

            return res.json() as Promise<EnvironmentLogin>;
        });
    } catch (error) {
        throw new Error(`Error fetching evaluation: ${error}`);
    }
}

/**
 * Post an evaluation to the backend, describing the result of running a given test.
 */
export async function createEvaluation(
    token: string,
    {
        variant_run_id,
        html_blob,
        replayed_elapsed_seconds,
        replayed_elapsed_seconds_separated,
        initiation_type = 'Manual',
    }: {
        variant_run_id: string;
        html_blob: string;
        replayed_elapsed_seconds: number;
        replayed_elapsed_seconds_separated: number[];
        initiation_type?: 'Manual' | 'Automatic';
    },
) {
    try {
        return fetch(`${BACKEND_URL}/v1/evaluations`, {
            method: 'POST',
            headers: createHeaders(token),
            body: JSON.stringify({
                variant_run_id,
                html_blob,
                replayed_elapsed_seconds,
                replayed_elapsed_seconds_separated,
                initiation_type,
            }),
        }).then((res) => {
            if (!res.ok && res.status !== 503) {
                res.json().then((errorBody) =>
                    console.error('Failed to create evaluation:', errorBody),
                );
                throw new Error(res.statusText);
            }

            return res.json();
        });
    } catch (error) {
        throw new Error(`Error creating evaluation: ${error}`);
    }
}
