import { EnvironmentType, SuiteType, TestType } from "../utils/typesInterface";

// Extension ID - consistent across development and production
// The development manifest includes a key that generates this same ID
const extensionId = "pagedbefhikbkdlkmhfohdlafjkielln";
const installLink = "https://chromewebstore.google.com/detail/bottestai/pagedbefhikbkdlkmhfohdlafjkielln";

interface ExtensionMessage {
  type: string;
  [key: string]: unknown;
}

export function handleExtensionButtonClick(message: ExtensionMessage) {
  if (chrome && chrome.runtime && chrome.runtime.sendMessage) {
    // Check if the extension is installed
    chrome.runtime.sendMessage(extensionId, message,
      function (response) {
        if (message?.type === "checkInstalled" && !response?.installed) {
          // If not installed, open the Chrome Web Store
          window.open(installLink, "_blank");
          return;
        }
      });
  } else {
    window.open(installLink, "_blank");
    return;
  }
}

export function syncExtensionLocalStorage() {
  if (chrome && chrome.runtime && chrome.runtime.sendMessage) {
    const botId = localStorage.getItem("selectedBotId");
    const suiteId = localStorage.getItem("selectedSuiteId");
    const environmentId = localStorage.getItem("selectedEnvironmentId");

    // early exit if nothing to sync
    if (!botId && !suiteId && !environmentId) {
      return;
    }

    chrome.runtime.sendMessage(extensionId, {
      type: "syncLocalStorage",
      botId: botId,
      suiteId: suiteId,
      environmentId: environmentId,
    });
  } else {
    // we can just return
    return;
  }
}

export function extensionStopTest(token: string, environment: EnvironmentType, testData: TestType, suite: SuiteType) {
  if (testData.use_default_iteration_count) testData.iteration_count = suite.default_iteration_count ?? testData.iteration_count;

  const message = {
    type: "stopTest",
    test: testData,
    environment: environment,
    token: token,
  };
  handleExtensionButtonClick(message);
}

export function extensionRunTest(token: string, environment: EnvironmentType, testData: TestType, suite: SuiteType, maxReplayTabs: number) {
  if (testData.use_default_iteration_count) testData.iteration_count = suite.default_iteration_count ?? testData.iteration_count;
  const idleTimeoutSeconds = suite.idle_timeout_seconds ?? 10;
  const totalTimeoutSeconds = suite.total_timeout_seconds ?? 45;

  const message = {
    type: "runTest",
    test: testData,
    environment: environment,
    token: token,
    browser_max_replay_tabs: maxReplayTabs,
    idleTimeout: idleTimeoutSeconds,
    totalTimeout: totalTimeoutSeconds,
  };
  handleExtensionButtonClick(message);
}


export function extensionRunTests(token: string, environment: EnvironmentType, testsData: TestType[], suiteRunId: string, suite: SuiteType, maxReplayTabs: number) {
  // update each testData with the default iteration count if is is configured for default
  testsData.forEach((testData) => {
    if (testData.use_default_iteration_count) testData.iteration_count = suite.default_iteration_count ?? testData.iteration_count
  });

  const idleTimeoutSeconds = suite.idle_timeout_seconds ?? 10;
  const totalTimeoutSeconds = suite.total_timeout_seconds ?? 45;

  const message = {
    type: "runSuite",
    tests: testsData.filter((testData) => testData.full_run_enabled),
    environment: environment,
    token: token,
    suiteRunId: suiteRunId,
    maxReplayTabs: maxReplayTabs,
    idleTimeout: idleTimeoutSeconds,
    totalTimeout: totalTimeoutSeconds,
  };
  handleExtensionButtonClick(message);
}

export function extensionStopTests(token: string, environment: EnvironmentType, testsData: TestType[], suite: SuiteType) {
  // update each testData with the default iteration count if is is configured for default
  testsData.forEach((testData) => {
    if (testData.use_default_iteration_count) testData.iteration_count = suite.default_iteration_count ?? testData.iteration_count
  });

  // for each test run Running send the stop command
  testsData.forEach((testData) => {
    if (testData.status === "Running") {
      const message = {
        type: "stopTest",
        test: testData,
        environment: environment,
        token: token,
      };
      handleExtensionButtonClick(message);
    }
  })
}

const extensionUtils = { handleExtensionButtonClick, extensionRunTest, extensionRunTests, extensionStopTests };
export default extensionUtils;