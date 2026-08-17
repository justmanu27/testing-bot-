import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';

// Mock data
export const mockBots = [
  {
    id: 'bot-1',
    name: 'Test Bot 1',
    description: 'A test bot for testing',
    interaction_type: 'chat',
  },
  {
    id: 'bot-2',
    name: 'Test Bot 2',
    description: 'Another test bot',
    interaction_type: 'voice',
  },
];

export const mockSuites = [
  {
    id: 'suite-1',
    name: 'Test Suite 1',
    description: 'A test suite',
    status: 'active',
    status_info: null,
    default_success_criteria: 'Pass all tests',
    default_variant_count: 3,
    default_iteration_count: 5,
    default_variant_language_settings: [{ language: 'en', count: 3 }],
    default_baselines_enabled: true,
    idle_timeout_seconds: 30,
    total_timeout_seconds: 300,
  },
  {
    id: 'suite-2',
    name: 'Test Suite 2',
    description: 'Another test suite',
    status: 'active',
    status_info: null,
    default_success_criteria: 'Custom criteria',
    default_variant_count: 2,
    default_iteration_count: 3,
    default_variant_language_settings: [{ language: 'en', count: 2 }],
    default_baselines_enabled: false,
    idle_timeout_seconds: 60,
    total_timeout_seconds: 600,
  },
];

export const mockEnvironments = [
  {
    id: 'env-1',
    name: 'Development',
    url: 'https://dev.example.com',
    status: 'active',
  },
  {
    id: 'env-2',
    name: 'Production',
    url: 'https://prod.example.com',
    status: 'active',
  },
];

const baseUrl = 'http://localhost:3001/api';

// Request handlers
export const handlers = [
  // Get bots for user
  http.get(`${baseUrl}/v1/users/:userId/bots`, () => {
    return HttpResponse.json({ data: mockBots });
  }),

  // Get bots for organization
  http.get(`${baseUrl}/v1/organizations/:orgId/bots`, () => {
    return HttpResponse.json({ data: mockBots });
  }),

  // Get suites for bot
  http.get(`${baseUrl}/v1/bots/:botId/suites`, () => {
    return HttpResponse.json({ data: mockSuites });
  }),

  // Get all suites
  http.get(`${baseUrl}/v1/bots/suites`, () => {
    return HttpResponse.json({ data: mockSuites });
  }),

  // Get specific suite
  http.get(`${baseUrl}/v1/suites/:suiteId`, ({ params }) => {
    const suite = mockSuites.find((s) => s.id === params.suiteId);
    if (suite) {
      return HttpResponse.json(suite);
    }
    return new HttpResponse(null, { status: 404 });
  }),

  // Get suite variant CSV
  http.get(`${baseUrl}/v1/suites/:suiteId/variant_csv`, () => {
    return HttpResponse.json({ data: 'variant,language\nv1,en\nv2,es' });
  }),

  // Get all suite baselines
  http.get(`${baseUrl}/v1/suites/:suiteId/all_baselines`, () => {
    return HttpResponse.json({
      data: [
        {
          test_id: 'test-1',
          test_name: 'Test 1',
          baselines: [
            {
              id: 'baseline-1',
              name: 'Baseline 1',
              html_blob: '<p>Test</p>',
              test_id: 'test-1',
              created_at: '2024-01-01T00:00:00Z',
              created_by: 'user-1',
              last_updated_at: '2024-01-01T00:00:00Z',
              last_updated_by: 'user-1',
            },
          ],
        },
      ],
    });
  }),

  // Get environments
  http.get(`${baseUrl}/v1/bots/:botId/environments`, () => {
    return HttpResponse.json({ data: mockEnvironments });
  }),

  // Generic POST handler for testing
  http.post(`${baseUrl}/v1/*`, () => {
    return HttpResponse.json({ success: true });
  }),

  // Generic PUT handler for testing
  http.put(`${baseUrl}/v1/*`, () => {
    return HttpResponse.json({ success: true });
  }),

  // Generic DELETE handler for testing
  http.delete(`${baseUrl}/v1/*`, () => {
    return HttpResponse.json({ success: true });
  }),
];

// Setup server
export const server = setupServer(...handlers);
