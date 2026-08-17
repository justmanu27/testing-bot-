import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useApi } from '@/hooks/useApi';
import { http, HttpResponse } from 'msw';
import { server } from '../../__mocks__/handlers';

describe('useApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should initialize with default values', () => {
    const { result } = renderHook(() => useApi());

    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBe(null);
    expect(typeof result.current.request).toBe('function');
  });

  it('should set loading to false after request completes', async () => {
    const { result } = renderHook(() => useApi());

    // Loading should be false initially
    expect(result.current.loading).toBe(false);

    await act(async () => {
      await result.current.request({
        url: '/v1/users/test-user/bots',
        method: 'GET',
      });
    });

    // Loading should be false after request completes
    expect(result.current.loading).toBe(false);
  });

  it('should return data on successful request', async () => {
    const { result } = renderHook(() => useApi());

    let responseData: any;

    await act(async () => {
      responseData = await result.current.request({
        url: '/v1/users/test-user/bots',
        method: 'GET',
      });
    });

    expect(responseData).toBeDefined();
    expect(responseData.data).toHaveLength(2);
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBe(null);
  });

  it('should handle network errors', async () => {
    server.use(
      http.get('http://localhost:3001/api/v1/error-test', () => {
        return HttpResponse.error();
      })
    );

    const { result } = renderHook(() => useApi());

    await act(async () => {
      try {
        await result.current.request({
          url: '/v1/error-test',
          method: 'GET',
        });
      } catch (error) {
        // Error is expected
      }
    });

    expect(result.current.error).not.toBe(null);
    expect(result.current.loading).toBe(false);
  });

  it('should handle 503 errors with toast notification', async () => {
    const { toast } = await import('react-toastify');

    server.use(
      http.get('http://localhost:3001/api/v1/timeout-test', () => {
        return new HttpResponse(null, { status: 503 });
      })
    );

    const { result } = renderHook(() => useApi());

    await act(async () => {
      try {
        await result.current.request({
          url: '/v1/timeout-test',
          method: 'GET',
        });
      } catch (error) {
        // Error is expected
      }
    });

    expect(toast.info).toHaveBeenCalledWith(
      expect.stringContaining('taking longer than expected')
    );
  });

  it('should ignore 503 errors when ignore503 option is true', async () => {
    const { toast } = await import('react-toastify');
    vi.mocked(toast.info).mockClear();

    server.use(
      http.get('http://localhost:3001/api/v1/timeout-ignore-test', () => {
        return new HttpResponse(null, { status: 503 });
      })
    );

    const { result } = renderHook(() => useApi());

    await act(async () => {
      try {
        await result.current.request(
          {
            url: '/v1/timeout-ignore-test',
            method: 'GET',
          },
          { ignore503: true }
        );
      } catch (error) {
        // Error is expected
      }
    });

    expect(toast.info).not.toHaveBeenCalled();
  });

  it('should handle POST requests', async () => {
    const { result } = renderHook(() => useApi());

    let responseData: any;

    await act(async () => {
      responseData = await result.current.request({
        url: '/v1/bots',
        method: 'POST',
        data: { name: 'New Bot' },
      });
    });

    expect(responseData).toBeDefined();
    expect(responseData.success).toBe(true);
  });

  it('should handle PUT requests', async () => {
    const { result } = renderHook(() => useApi());

    let responseData: any;

    await act(async () => {
      responseData = await result.current.request({
        url: '/v1/bots/bot-1',
        method: 'PUT',
        data: { name: 'Updated Bot' },
      });
    });

    expect(responseData).toBeDefined();
    expect(responseData.success).toBe(true);
  });

  it('should handle DELETE requests', async () => {
    const { result } = renderHook(() => useApi());

    let responseData: any;

    await act(async () => {
      responseData = await result.current.request({
        url: '/v1/bots/bot-1',
        method: 'DELETE',
      });
    });

    expect(responseData).toBeDefined();
    expect(responseData.success).toBe(true);
  });

  it('should handle 404 errors', async () => {
    server.use(
      http.get('http://localhost:3001/api/v1/not-found', () => {
        return new HttpResponse(null, { status: 404 });
      })
    );

    const { result } = renderHook(() => useApi());

    await act(async () => {
      try {
        await result.current.request({
          url: '/v1/not-found',
          method: 'GET',
        });
      } catch (error) {
        // Error is expected
      }
    });

    expect(result.current.error).not.toBe(null);
  });
});
