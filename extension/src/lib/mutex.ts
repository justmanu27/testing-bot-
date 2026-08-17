/**
 * Simple async mutex for preventing race conditions in concurrent async operations.
 * Uses a promise-based queue to ensure only one caller executes at a time.
 */

interface MutexState {
    locked: boolean;
    waitQueue: Array<() => void>;
}

function createMutex(): {
    acquire: () => Promise<() => void>;
    runExclusive: <T>(fn: () => Promise<T>) => Promise<T>;
} {
    const state: MutexState = {
        locked: false,
        waitQueue: [],
    };

    function createRelease(): () => void {
        return () => {
            if (state.waitQueue.length > 0) {
                // Pass lock to next waiter
                const next = state.waitQueue.shift();
                if (next) {
                    next();
                }
            } else {
                state.locked = false;
            }
        };
    }

    /**
     * Acquires the lock. If already locked, waits until it becomes available.
     * Returns a release function that MUST be called when done.
     */
    async function acquire(): Promise<() => void> {
        if (!state.locked) {
            state.locked = true;
            return createRelease();
        }

        // Wait in queue until lock is available
        await new Promise<void>((resolve) => {
            state.waitQueue.push(resolve);
        });

        return createRelease();
    }

    /**
     * Executes a function while holding the lock.
     * Automatically releases the lock when done (even on error).
     */
    async function runExclusive<T>(fn: () => Promise<T>): Promise<T> {
        const release = await acquire();
        try {
            return await fn();
        } finally {
            release();
        }
    }

    return {
        acquire,
        runExclusive,
    };
}

// Singleton mutexes for specific operations
export const queueMutex = createMutex();
export const dictionaryMutex = createMutex();
