import _getPort from 'get-port';

/**
 * Get an available port, incrementing if the requested port is in use
 */
export default async function getPort(host: string, port: number): Promise<number> {
    const result = await _getPort({ host, port });

    // Return this port if it's available
    if (result === port) {
        return result;
    }

    // Recursively try the next port
    return getPort(host, port + 1);
}
