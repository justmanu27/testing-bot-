/**
 * Shared API module for making HTTP requests to the backend.
 * This module provides a centralized location for all API calls,
 * eliminating duplication between background and popup code.
 */

// ============================================================================
// Core API Utilities
// ============================================================================

/**
 * Backend URL - uses environment variable with fallback to localhost:8000
 */
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8000';

/**
 * Base configuration for API requests.
 */
export interface ApiRequestConfig {
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: object;
    token?: string;
}

/**
 * Creates standard headers for API requests.
 */
export function createHeaders(token?: string): HeadersInit {
    const headers: HeadersInit = {
        'Content-Type': 'application/json',
    };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
}

/**
 * Generic API request function that handles common patterns.
 */
export async function apiRequest<T>(endpoint: string, config: ApiRequestConfig): Promise<T> {
    const { method, body, token } = config;
    const url = `${BACKEND_URL}${endpoint}`;

    const response = await fetch(url, {
        method,
        headers: createHeaders(token),
        ...(body && { body: JSON.stringify(body) }),
    });

    if (!response.ok) {
        // Log the error response for debugging
        response
            .json()
            .then((errorBody) => {
                console.error('API request failed:', endpoint, errorBody);
            })
            .catch(() => {
                // Response body could not be parsed as JSON
                console.error('API request failed:', endpoint, response.statusText);
            });
        throw new Error(response.statusText);
    }

    return response.json();
}

// ============================================================================
// Bot API
// ============================================================================

export async function createBot(
    token: string,
    params: {
        name: string;
        organization_id: string | null;
        user_id: string;
    },
): Promise<Bot> {
    const body: { name: string; organization_id?: string; user_id?: string } = {
        name: params.name,
    };

    // REQ: Should send either 'organization_id' or 'user_id', but not both.
    if (params.organization_id) {
        body.organization_id = params.organization_id;
    } else {
        body.user_id = params.user_id;
    }

    return apiRequest<Bot>('/v1/bots', { method: 'POST', body, token });
}

export async function getAllBots(
    token: string,
    user_id: string,
    organization_id: string,
): Promise<{ data: Bot[] }> {
    try {
        const endpointPath = organization_id
            ? `organizations/${organization_id}/bots`
            : `users/${user_id}/bots`;

        return apiRequest<{ data: Bot[] }>(`/v1/${endpointPath}`, {
            method: 'GET',
            token,
        });
    } catch (error) {
        // Return empty data on error for backwards compatibility
        console.error(`Failed to get all bots: ${error}`);
        return { data: [] };
    }
}

// ============================================================================
// Environment API
// ============================================================================

export async function createEnvironment(
    token: string,
    params: { name: string; bot_id: string; url?: string },
): Promise<Environment> {
    return apiRequest<Environment>('/v1/environments', {
        method: 'POST',
        body: params,
        token,
    });
}

export async function getEnvironmentsOfBot(
    token: string,
    bot_id: string,
): Promise<{ data: Environment[] }> {
    return apiRequest<{ data: Environment[] }>(`/v1/bots/${bot_id}/environments`, {
        method: 'GET',
        token,
    });
}

export async function getEnvironment(token: string, environment_id: string): Promise<Environment> {
    return apiRequest<Environment>(`/v1/environments/${environment_id}`, {
        method: 'GET',
        token,
    });
}

// ============================================================================
// Suite API
// ============================================================================

export async function createSuite(
    token: string,
    params: { name: string; bot_id: string },
): Promise<Suite> {
    return apiRequest<Suite>('/v1/suites', {
        method: 'POST',
        body: params,
        token,
    });
}

export async function getSuitesOfBot(token: string, bot_id: string): Promise<{ data: Suite[] }> {
    return apiRequest<{ data: Suite[] }>(`/v1/bots/${bot_id}/suites`, {
        method: 'GET',
        token,
    });
}

// ============================================================================
// Suite Run API
// ============================================================================

export async function createSuiteRun(
    token: string,
    params: {
        suite_id: string;
        environment_id: string;
        initiation_type?: 'Manual' | 'Schedule';
    },
): Promise<SuiteRun> {
    const { environment_id, ...body } = params;
    const envQuery = environment_id ? `?environment_id=${environment_id}` : '';

    return apiRequest<SuiteRun>(`/v1/suite_runs${envQuery}`, {
        method: 'POST',
        body: { ...body, environment_id },
        token,
    });
}

export async function stopSuiteRun(token: string, suiteRunId: string): Promise<SuiteRun> {
    return apiRequest<SuiteRun>(`/v1/suite_runs/${suiteRunId}/stop`, {
        method: 'POST',
        token,
    });
}

// ============================================================================
// Test API
// ============================================================================

export async function createTest(
    token: string,
    params: { name: string; suite_id: string },
): Promise<Test> {
    return apiRequest<Test>('/v1/tests', {
        method: 'POST',
        body: params,
        token,
    });
}

export async function getTestsOfSuite(
    token: string,
    suite_id: string,
    environment_id?: string,
): Promise<{ data: Test[] }> {
    const envQuery = environment_id ? `?environment_id=${environment_id}` : '';
    return apiRequest<{ data: Test[] }>(`/v1/suites/${suite_id}/tests${envQuery}`, {
        method: 'GET',
        token,
    });
}

export async function getTestName(
    token: string,
    replay_json: TObject,
    suite_id: string,
): Promise<{ name: string }> {
    return apiRequest<{ name: string }>('/v1/tests/name', {
        method: 'POST',
        body: { replay_json: { events: replay_json }, suite_id },
        token,
    });
}

// ============================================================================
// Test Run API
// ============================================================================

export async function createTestRun(
    token: string,
    params: {
        environment_id: string;
        test_id: string;
        initiation_type?: string;
        suite_run_id: string | null;
    },
): Promise<TestRun> {
    const { initiation_type = 'Manual', suite_run_id, ...rest } = params;
    const body = {
        ...rest,
        initiation_type,
        ...(suite_run_id ? { suite_run_id } : {}),
    };

    return apiRequest<TestRun>('/v1/test_runs', {
        method: 'POST',
        body,
        token,
    });
}

export async function stopTestRun(token: string, testRunId: string): Promise<TestRun> {
    return apiRequest<TestRun>(`/v1/test_runs/${testRunId}/stop`, {
        method: 'POST',
        token,
    });
}

// ============================================================================
// Variant API
// ============================================================================

export async function createVariant(
    token: string,
    params: { test_id: string; replay_json: TObject },
): Promise<Variant> {
    return apiRequest<Variant>('/v1/variants', {
        method: 'POST',
        body: {
            test_id: params.test_id,
            replay_json: { events: params.replay_json },
        },
        token,
    });
}

export async function getVariantsOfTest(
    token: string,
    test_id: string,
): Promise<{ data: Variant[] }> {
    return apiRequest<{ data: Variant[] }>(`/v1/tests/${test_id}/variants`, {
        method: 'GET',
        token,
    });
}

// ============================================================================
// Variant Run API
// ============================================================================

/**
 * Creates a variant run with automatic retry support.
 */
export async function createVariantRun(
    token: string,
    params: { test_run_id?: string; variant_id?: string; initiation_type?: string },
    retries = 6,
): Promise<VariantRun> {
    const { initiation_type = 'Manual', ...rest } = params;

    try {
        return await apiRequest<VariantRun>('/v1/variant_runs', {
            method: 'POST',
            body: { ...rest, initiation_type },
            token,
        });
    } catch (error) {
        if (retries > 0) {
            console.warn(`Variant run creation failed. Retrying ${retries} more times...`);
            // Import dynamically to avoid circular dependency
            const delay = Math.floor(Math.random() * 500) + 500;
            await new Promise((resolve) => setTimeout(resolve, delay));
            return createVariantRun(token, params, retries - 1);
        }
        throw error;
    }
}

export async function stopVariantRun(
    token: string,
    variantId: string,
): Promise<VariantRun | undefined> {
    try {
        return await apiRequest<VariantRun>(`/v1/variants/${variantId}/stop`, {
            method: 'POST',
            token,
        });
    } catch (error) {
        console.error('Error stopping variant run:', error);
        return undefined;
    }
}

export async function deleteVariantRun(
    token: string,
    variantId: string,
): Promise<{ success: boolean } | undefined> {
    try {
        return await apiRequest<{ success: boolean }>(`/v1/variants/${variantId}/delete_runs`, {
            method: 'POST',
            token,
        });
    } catch (error) {
        console.error('Error deleting variant run:', error);
        return undefined;
    }
}

// ============================================================================
// Baseline API
// ============================================================================

export async function createBaseline(
    token: string,
    params: {
        name: string;
        html_blob: string;
        test_id: string;
        replay_json: TObject;
    },
): Promise<Baseline> {
    return apiRequest<Baseline>('/v1/baselines', {
        method: 'POST',
        body: {
            name: params.name,
            html_blob: params.html_blob,
            test_id: params.test_id,
            replay_json: { events: params.replay_json },
        },
        token,
    });
}
