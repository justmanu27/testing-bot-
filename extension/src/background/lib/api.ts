/**
 * Background script API exports.
 * Re-exports from the shared API module for backward compatibility
 * and to provide a clean import path for background scripts.
 */

// Re-export all API functions from the shared module
export {
  // Core utilities
  apiRequest,
  createHeaders,
  type ApiRequestConfig,
  // Variant Run APIs (commonly used in background)
  stopVariantRun,
  deleteVariantRun,
  createVariantRun,
  // Test Run APIs
  createTestRun,
  stopTestRun,
  // Suite Run APIs
  stopSuiteRun,
  createSuiteRun,
  // Other APIs
  createBot,
  getAllBots,
  createEnvironment,
  getEnvironmentsOfBot,
  getEnvironment,
  createSuite,
  getSuitesOfBot,
  createTest,
  getTestsOfSuite,
  getTestName,
  createVariant,
  getVariantsOfTest,
  createBaseline,
} from '../../lib/api';
