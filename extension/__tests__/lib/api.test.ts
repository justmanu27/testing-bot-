import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

// Mock process.env before importing
vi.stubGlobal('process', {
  env: {
    BACKEND_URL: 'https://api.test.com',
  },
});

// Mock fetch
const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

import {
  apiRequest,
  createHeaders,
  createBot,
  getAllBots,
  createEnvironment,
  getEnvironmentsOfBot,
  getEnvironment,
  createSuite,
  getSuitesOfBot,
  createSuiteRun,
  stopSuiteRun,
  createTest,
  getTestsOfSuite,
  getTestName,
  createTestRun,
  stopTestRun,
  createVariant,
  getVariantsOfTest,
  createVariantRun,
  stopVariantRun,
  deleteVariantRun,
  createBaseline,
} from '../../src/lib/api';

describe('Shared API Module', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('createHeaders', () => {
    it('should include Content-Type header', () => {
      const headers = createHeaders();
      expect(headers['Content-Type']).toBe('application/json');
    });

    it('should include Authorization header when token is provided', () => {
      const headers = createHeaders('test-token');
      expect(headers['Authorization']).toBe('Bearer test-token');
    });

    it('should not include Authorization header when no token', () => {
      const headers = createHeaders();
      expect(headers['Authorization']).toBeUndefined();
    });

    it('should not include Authorization header for empty token', () => {
      const headers = createHeaders('');
      expect(headers['Authorization']).toBeUndefined();
    });
  });

  describe('apiRequest', () => {
    it('should make GET request with correct URL', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: 'test' }),
      });

      await apiRequest('/v1/test', { method: 'GET' });

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.test.com/v1/test',
        expect.objectContaining({ method: 'GET' })
      );
    });

    it('should make POST request with body', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: 'test' }),
      });

      await apiRequest('/v1/test', {
        method: 'POST',
        body: { name: 'test' },
      });

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.test.com/v1/test',
        expect.objectContaining({
          method: 'POST',
          body: JSON.stringify({ name: 'test' }),
        })
      );
    });

    it('should include token in headers', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: 'test' }),
      });

      await apiRequest('/v1/test', { method: 'GET', token: 'my-token' });

      expect(mockFetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer my-token',
          }),
        })
      );
    });

    it('should throw error on non-ok response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        statusText: 'Not Found',
        json: () => Promise.resolve({ error: 'Not found' }),
      });

      await expect(apiRequest('/v1/test', { method: 'GET' })).rejects.toThrow(
        'Not Found'
      );
    });

    it('should return parsed JSON response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ id: '123', name: 'test' }),
      });

      const result = await apiRequest('/v1/test', { method: 'GET' });

      expect(result).toEqual({ id: '123', name: 'test' });
    });
  });

  describe('Bot API', () => {
    describe('createBot', () => {
      it('should create bot with organization_id', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'bot-1', name: 'Test Bot' }),
        });

        const result = await createBot('token', {
          name: 'Test Bot',
          organization_id: 'org-1',
          user_id: 'user-1',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/bots',
          expect.objectContaining({
            method: 'POST',
            body: JSON.stringify({ name: 'Test Bot', organization_id: 'org-1' }),
          })
        );
        expect(result).toEqual({ id: 'bot-1', name: 'Test Bot' });
      });

      it('should create bot with user_id when no organization_id', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'bot-1', name: 'Test Bot' }),
        });

        await createBot('token', {
          name: 'Test Bot',
          organization_id: null,
          user_id: 'user-1',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            body: JSON.stringify({ name: 'Test Bot', user_id: 'user-1' }),
          })
        );
      });
    });

    describe('getAllBots', () => {
      it('should get bots for organization', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: [{ id: 'bot-1' }] }),
        });

        const result = await getAllBots('token', 'user-1', 'org-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/organizations/org-1/bots',
          expect.any(Object)
        );
        expect(result).toEqual({ data: [{ id: 'bot-1' }] });
      });

      it('should get bots for user when no organization', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: [{ id: 'bot-1' }] }),
        });

        await getAllBots('token', 'user-1', '');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/users/user-1/bots',
          expect.any(Object)
        );
      });

      it('should return empty data on error', async () => {
        mockFetch.mockRejectedValueOnce(new Error('Network error'));

        const result = await getAllBots('token', 'user-1', 'org-1');

        expect(result).toEqual({ data: [] });
      });
    });
  });

  describe('Environment API', () => {
    describe('createEnvironment', () => {
      it('should create environment', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'env-1', name: 'Production' }),
        });

        const result = await createEnvironment('token', {
          name: 'Production',
          bot_id: 'bot-1',
          url: 'https://example.com',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/environments',
          expect.objectContaining({
            method: 'POST',
          })
        );
        expect(result).toEqual({ id: 'env-1', name: 'Production' });
      });
    });

    describe('getEnvironmentsOfBot', () => {
      it('should get environments for bot', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: [{ id: 'env-1' }] }),
        });

        const result = await getEnvironmentsOfBot('token', 'bot-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/bots/bot-1/environments',
          expect.any(Object)
        );
        expect(result).toEqual({ data: [{ id: 'env-1' }] });
      });
    });

    describe('getEnvironment', () => {
      it('should get single environment', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'env-1', name: 'Production' }),
        });

        const result = await getEnvironment('token', 'env-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/environments/env-1',
          expect.any(Object)
        );
        expect(result).toEqual({ id: 'env-1', name: 'Production' });
      });
    });
  });

  describe('Suite API', () => {
    describe('createSuite', () => {
      it('should create suite', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'suite-1', name: 'Test Suite' }),
        });

        const result = await createSuite('token', {
          name: 'Test Suite',
          bot_id: 'bot-1',
        });

        expect(result).toEqual({ id: 'suite-1', name: 'Test Suite' });
      });
    });

    describe('getSuitesOfBot', () => {
      it('should get suites for bot', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: [{ id: 'suite-1' }] }),
        });

        const result = await getSuitesOfBot('token', 'bot-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/bots/bot-1/suites',
          expect.any(Object)
        );
        expect(result).toEqual({ data: [{ id: 'suite-1' }] });
      });
    });
  });

  describe('Suite Run API', () => {
    describe('createSuiteRun', () => {
      it('should create suite run with environment_id query', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'run-1' }),
        });

        await createSuiteRun('token', {
          suite_id: 'suite-1',
          environment_id: 'env-1',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/suite_runs?environment_id=env-1',
          expect.any(Object)
        );
      });

      it('should include initiation_type in body', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'run-1' }),
        });

        await createSuiteRun('token', {
          suite_id: 'suite-1',
          environment_id: 'env-1',
          initiation_type: 'Schedule',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            body: expect.stringContaining('Schedule'),
          })
        );
      });
    });

    describe('stopSuiteRun', () => {
      it('should stop suite run', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'run-1', status: 'stopped' }),
        });

        const result = await stopSuiteRun('token', 'run-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/suite_runs/run-1/stop',
          expect.objectContaining({ method: 'POST' })
        );
        expect(result).toEqual({ id: 'run-1', status: 'stopped' });
      });
    });
  });

  describe('Test API', () => {
    describe('createTest', () => {
      it('should create test', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'test-1', name: 'Login Test' }),
        });

        const result = await createTest('token', {
          name: 'Login Test',
          suite_id: 'suite-1',
        });

        expect(result).toEqual({ id: 'test-1', name: 'Login Test' });
      });
    });

    describe('getTestsOfSuite', () => {
      it('should get tests without environment_id', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: [{ id: 'test-1' }] }),
        });

        await getTestsOfSuite('token', 'suite-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/suites/suite-1/tests',
          expect.any(Object)
        );
      });

      it('should get tests with environment_id', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: [{ id: 'test-1' }] }),
        });

        await getTestsOfSuite('token', 'suite-1', 'env-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/suites/suite-1/tests?environment_id=env-1',
          expect.any(Object)
        );
      });
    });

    describe('getTestName', () => {
      it('should get test name suggestion', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ name: 'Suggested Name' }),
        });

        const result = await getTestName('token', [], 'suite-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/tests/name',
          expect.objectContaining({
            method: 'POST',
          })
        );
        expect(result).toEqual({ name: 'Suggested Name' });
      });
    });
  });

  describe('Test Run API', () => {
    describe('createTestRun', () => {
      it('should create test run', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'run-1' }),
        });

        const result = await createTestRun('token', {
          environment_id: 'env-1',
          test_id: 'test-1',
          suite_run_id: null,
        });

        expect(result).toEqual({ id: 'run-1' });
      });

      it('should include suite_run_id when provided', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'run-1' }),
        });

        await createTestRun('token', {
          environment_id: 'env-1',
          test_id: 'test-1',
          suite_run_id: 'suite-run-1',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            body: expect.stringContaining('suite-run-1'),
          })
        );
      });

      it('should default to Manual initiation_type', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'run-1' }),
        });

        await createTestRun('token', {
          environment_id: 'env-1',
          test_id: 'test-1',
          suite_run_id: null,
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            body: expect.stringContaining('Manual'),
          })
        );
      });
    });

    describe('stopTestRun', () => {
      it('should stop test run', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'run-1', status: 'stopped' }),
        });

        const result = await stopTestRun('token', 'run-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/test_runs/run-1/stop',
          expect.objectContaining({ method: 'POST' })
        );
        expect(result).toEqual({ id: 'run-1', status: 'stopped' });
      });
    });
  });

  describe('Variant API', () => {
    describe('createVariant', () => {
      it('should create variant', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'var-1' }),
        });

        const result = await createVariant('token', {
          test_id: 'test-1',
          replay_json: [{ type: 'click' }],
        });

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/variants',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('events'),
          })
        );
        expect(result).toEqual({ id: 'var-1' });
      });
    });

    describe('getVariantsOfTest', () => {
      it('should get variants for test', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: [{ id: 'var-1' }] }),
        });

        const result = await getVariantsOfTest('token', 'test-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/tests/test-1/variants',
          expect.any(Object)
        );
        expect(result).toEqual({ data: [{ id: 'var-1' }] });
      });
    });
  });

  describe('Variant Run API', () => {
    describe('createVariantRun', () => {
      it('should create variant run', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'run-1' }),
        });

        const result = await createVariantRun('token', {
          test_run_id: 'test-run-1',
          variant_id: 'var-1',
        });

        expect(result).toEqual({ id: 'run-1' });
      });

      it('should retry on failure', async () => {
        mockFetch
          .mockRejectedValueOnce(new Error('Network error'))
          .mockResolvedValueOnce({
            ok: true,
            json: () => Promise.resolve({ id: 'run-1' }),
          });

        const result = await createVariantRun(
          'token',
          { test_run_id: 'test-run-1', variant_id: 'var-1' },
          2
        );

        expect(mockFetch).toHaveBeenCalledTimes(2);
        expect(result).toEqual({ id: 'run-1' });
      });

      it('should throw after all retries exhausted', async () => {
        mockFetch.mockRejectedValue(new Error('Network error'));

        await expect(
          createVariantRun(
            'token',
            { test_run_id: 'test-run-1', variant_id: 'var-1' },
            1
          )
        ).rejects.toThrow();
      });
    });

    describe('stopVariantRun', () => {
      it('should stop variant run', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'run-1' }),
        });

        const result = await stopVariantRun('token', 'var-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/variants/var-1/stop',
          expect.objectContaining({ method: 'POST' })
        );
        expect(result).toEqual({ id: 'run-1' });
      });

      it('should return undefined on error', async () => {
        mockFetch.mockRejectedValueOnce(new Error('Network error'));

        const result = await stopVariantRun('token', 'var-1');

        expect(result).toBeUndefined();
      });
    });

    describe('deleteVariantRun', () => {
      it('should delete variant run', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ success: true }),
        });

        const result = await deleteVariantRun('token', 'var-1');

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/variants/var-1/delete_runs',
          expect.objectContaining({ method: 'POST' })
        );
        expect(result).toEqual({ success: true });
      });

      it('should return undefined on error', async () => {
        mockFetch.mockRejectedValueOnce(new Error('Network error'));

        const result = await deleteVariantRun('token', 'var-1');

        expect(result).toBeUndefined();
      });
    });
  });

  describe('Baseline API', () => {
    describe('createBaseline', () => {
      it('should create baseline', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'base-1', name: 'Baseline 1' }),
        });

        const result = await createBaseline('token', {
          name: 'Baseline 1',
          html_blob: '<html>test</html>',
          test_id: 'test-1',
          replay_json: [{ type: 'click' }],
        });

        expect(mockFetch).toHaveBeenCalledWith(
          'https://api.test.com/v1/baselines',
          expect.objectContaining({
            method: 'POST',
            body: expect.stringContaining('events'),
          })
        );
        expect(result).toEqual({ id: 'base-1', name: 'Baseline 1' });
      });

      it('should include all required fields in baseline', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'base-1' }),
        });

        await createBaseline('token', {
          name: 'My Baseline',
          html_blob: '<div>content</div>',
          test_id: 'test-123',
          replay_json: [{ type: 'click' }, { type: 'keyup' }],
        });

        const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
        expect(callBody.name).toBe('My Baseline');
        expect(callBody.html_blob).toBe('<div>content</div>');
        expect(callBody.test_id).toBe('test-123');
        expect(callBody.replay_json.events).toEqual([{ type: 'click' }, { type: 'keyup' }]);
      });
    });
  });

  describe('Error Handling', () => {
    it('should throw error on 500 response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        statusText: 'Internal Server Error',
        json: () => Promise.resolve({ error: 'Server error' }),
      });

      await expect(apiRequest('/v1/test', { method: 'GET' })).rejects.toThrow(
        'Internal Server Error'
      );
    });

    it('should throw error on 401 response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        statusText: 'Unauthorized',
        json: () => Promise.resolve({ error: 'Invalid token' }),
      });

      await expect(apiRequest('/v1/test', { method: 'GET', token: 'bad-token' })).rejects.toThrow(
        'Unauthorized'
      );
    });

    it('should throw error on 403 response', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        statusText: 'Forbidden',
        json: () => Promise.resolve({ error: 'Access denied' }),
      });

      await expect(apiRequest('/v1/test', { method: 'GET' })).rejects.toThrow(
        'Forbidden'
      );
    });

    it('should handle network errors', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      await expect(apiRequest('/v1/test', { method: 'GET' })).rejects.toThrow(
        'Network error'
      );
    });

    it('should handle timeout errors', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Timeout'));

      await expect(apiRequest('/v1/test', { method: 'GET' })).rejects.toThrow(
        'Timeout'
      );
    });
  });

  describe('Request Methods', () => {
    it('should make PUT request correctly', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      await apiRequest('/v1/test/1', {
        method: 'PUT',
        body: { name: 'updated' },
        token: 'token',
      });

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.test.com/v1/test/1',
        expect.objectContaining({
          method: 'PUT',
          body: JSON.stringify({ name: 'updated' }),
        })
      );
    });

    it('should make PATCH request correctly', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      await apiRequest('/v1/test/1', {
        method: 'PATCH',
        body: { status: 'active' },
        token: 'token',
      });

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.test.com/v1/test/1',
        expect.objectContaining({
          method: 'PATCH',
        })
      );
    });

    it('should make DELETE request correctly', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true }),
      });

      await apiRequest('/v1/test/1', {
        method: 'DELETE',
        token: 'token',
      });

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.test.com/v1/test/1',
        expect.objectContaining({
          method: 'DELETE',
        })
      );
    });
  });

  describe('createHeaders edge cases', () => {
    it('should handle whitespace token', () => {
      const headers = createHeaders('   ');
      expect(headers['Authorization']).toBe('Bearer    ');
    });

    it('should handle null token', () => {
      const headers = createHeaders(null as any);
      expect(headers['Authorization']).toBeUndefined();
    });
  });

  describe('Suite Run API edge cases', () => {
    it('should handle createSuiteRun without environment_id', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ id: 'run-1' }),
      });

      await createSuiteRun('token', {
        suite_id: 'suite-1',
        environment_id: '',
      });

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.test.com/v1/suite_runs',
        expect.any(Object)
      );
    });
  });

  describe('Variant Run API edge cases', () => {
    it('should exhaust all retries and throw', async () => {
      mockFetch.mockRejectedValue(new Error('Persistent failure'));

      await expect(
        createVariantRun(
          'token',
          { test_run_id: 'test-run-1', variant_id: 'var-1' },
          2
        )
      ).rejects.toThrow('Persistent failure');

      // Should have tried 2 times
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('should succeed on second retry', async () => {
      mockFetch
        .mockRejectedValueOnce(new Error('Temporary failure'))
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'run-1' }),
        });

      const result = await createVariantRun(
        'token',
        { test_run_id: 'test-run-1', variant_id: 'var-1' },
        3
      );

      expect(result).toEqual({ id: 'run-1' });
      expect(mockFetch).toHaveBeenCalledTimes(2);
    });

    it('should handle stopVariantRun errors gracefully', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Stop failed'));

      const result = await stopVariantRun('token', 'var-1');

      expect(result).toBeUndefined();
    });

    it('should handle deleteVariantRun errors gracefully', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Delete failed'));

      const result = await deleteVariantRun('token', 'var-1');

      expect(result).toBeUndefined();
    });
  });

  describe('Bot API edge cases', () => {
    it('should handle getAllBots with network error', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network error'));

      const result = await getAllBots('token', 'user-1', 'org-1');

      expect(result).toEqual({ data: [] });
    });

    it('should handle getAllBots with empty organization_id', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ data: [{ id: 'bot-1' }] }),
      });

      await getAllBots('token', 'user-1', null as any);

      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.test.com/v1/users/user-1/bots',
        expect.any(Object)
      );
    });
  });

  describe('Test Run API edge cases', () => {
    it('should include initiation_type in test run', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ id: 'run-1' }),
      });

      await createTestRun('token', {
        environment_id: 'env-1',
        test_id: 'test-1',
        initiation_type: 'Schedule',
        suite_run_id: null,
      });

      const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(callBody.initiation_type).toBe('Schedule');
    });

    it('should exclude null suite_run_id from body', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ id: 'run-1' }),
      });

      await createTestRun('token', {
        environment_id: 'env-1',
        test_id: 'test-1',
        suite_run_id: null,
      });

      const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(callBody.suite_run_id).toBeUndefined();
    });
  });

  describe('Variant API edge cases', () => {
    it('should wrap replay_json in events object', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ id: 'var-1' }),
      });

      await createVariant('token', {
        test_id: 'test-1',
        replay_json: [{ type: 'click' }, { type: 'mutation' }],
      });

      const callBody = JSON.parse(mockFetch.mock.calls[0][1].body);
      expect(callBody.replay_json.events).toEqual([{ type: 'click' }, { type: 'mutation' }]);
    });
  });
});
