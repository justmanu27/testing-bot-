/**
 * Global state and constants for the background script.
 */

// If the success rate is greater than 75%, we assume that the user was logged.
export const LOGIN_SUCCESS_THRESHOLD = 0.75;

// No authentication required in single-tenant mode
export const lastToken = '';

// Track login sessions that have been launched
export const loginsLaunched: string[] = [];

/**
 * Context for login operations
 */
export interface LoginContext {
    environment: Environment;
    testId: string;
    loginId: string;
    windowId: number;
}
