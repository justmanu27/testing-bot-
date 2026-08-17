import Browser from "webextension-polyfill";

/**
 * Sends a message to the background script, to play a test on a given tab.
 */
export function playRecord({
  variants,
  test,
  initialURL,
  environment,
  evaluation,
  tabConfig = {},
  tab,
  openTabs,
  shouldRemoveAfter = true,
}: {
  variants: Variant[];
  test: Test;
  initialURL: string;
  environment: Environment;
  tabConfig?: Browser.Tabs.CreateCreatePropertiesType;
  tab?: Browser.Tabs.Tab;
  shouldRemoveAfter?: boolean;
  evaluation: {
    test_run_id: string;
    selector_id: string;
    token: string;
  };
  openTabs?: Boolean;
}) {
  return Browser.runtime.sendMessage({
    type: "play",
    variants,
    test,
    initialURL,
    environment,
    tabConfig: { active: false, ...tabConfig },
    evaluation,
    shouldRemoveAfter,
    tab,
    openTabs,
  });
}

/**
 * Sends a message to the background script, to play a list of tests.
 * REQ: The items on the list should have the same fields that the object used for "playRecord".
 */
export function playSuite(items: PlaySuiteItem[]) {
  return Browser.runtime.sendMessage({
    type: "playSuite",
    items,
  });
}

/**
 * Sends a message to the background script, to open tab (where later a test will be played).
 */
export async function loadTab({
  initialURL,
  tabConfig,
  variantId,
  iteration,
}: {
  initialURL: string;
  tabConfig?: Browser.Tabs.CreateCreatePropertiesType;
  variantId: string;
  iteration: number;
}) {
  return Browser.runtime.sendMessage({
    type: "loadTab",
    initialURL,
    tabConfig: { active: false, ...tabConfig },
    variantId,
    iteration,
  }) as Promise<Browser.Tabs.Tab>;
}
