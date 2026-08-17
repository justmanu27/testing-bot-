import { useContext, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Browser from "webextension-polyfill";

import { getAllBots } from "@lib/Bots";
import { selectContext } from "../context/selectValuesContext";
import { getCurrentActiveTab, getLocalStorage } from "../../utils";
import Splash from "./Splash";

const routerState = { showSplash: true };

// Single-tenant mode: fixed system user
const SYSTEM_USER_ID = "system";

/**
 * Clears all entity-related localStorage data.
 * Call this when entities might be stale (e.g., no bots exist in database).
 */
function clearEntityStorage() {
  localStorage.removeItem("bot");
  localStorage.removeItem("suite");
  localStorage.removeItem("environment");
  localStorage.removeItem("tests");
  localStorage.removeItem("test");
  localStorage.removeItem("variant");
}

/**
 * Checks if a tab URL supports content script injection.
 * Chrome extensions cannot inject scripts into certain pages.
 */
function isContentScriptSupportedUrl(url?: string): boolean {
  if (!url) return false;

  // These URL schemes don't support content script injection
  const unsupportedSchemes = [
    'chrome://',
    'chrome-extension://',
    'about:',
    'edge://',
    'brave://',
    'opera://',
    'vivaldi://',
    'moz-extension://',
    'devtools://',
  ];

  return !unsupportedSchemes.some(scheme => url.startsWith(scheme));
}

export default function Index() {
  const navigate = useNavigate();
  const { setSelectValues } = useContext(selectContext);

  useEffect(() => {
    function switchStatus(status: ExtensionStatus) {
      if (status === "recording")
        return navigate("/recording", {
          state: routerState,
          replace: true,
        });

      if (status === "recordComplete")
        return navigate("/recordComplete", {
          state: routerState,
          replace: true,
        });

      if (status === "playing")
        return navigate("/testRunning", {
          state: routerState,
          replace: true,
        });

      if (status === "stoppedRecording")
        return navigate("/", {
          state: routerState,
          replace: true,
        });

      if (status === "stoppedPlaying")
        return navigate("/testComplete", {
          state: routerState,
          replace: true,
        });

      if (status === "shouldRunTest")
        return navigate("/runTest", { state: routerState, replace: true });
    }

    /**
     * Navigate to the appropriate screen based on current state.
     * Falls back to checking for existing bots if tab status cannot be determined.
     */
    async function handleNavigation() {
      // Single-tenant mode: ensure user is set to system user
      if (getLocalStorage("user")?.id !== SYSTEM_USER_ID) {
        // Clear local storage for fresh start
        clearEntityStorage();

        // Clear select values since they may have stale data
        setSelectValues({
          botsId: null,
          environmentsId: null,
          suitesId: null,
        });
      }
      localStorage.setItem("user", JSON.stringify({ id: SYSTEM_USER_ID }));

      // Get the current active tab
      const tab = await getCurrentActiveTab();
      const tabId = tab.id;
      const tabUrl = 'url' in tab ? tab.url : undefined;

      // Check if we can communicate with the content script on this tab
      const canCommunicateWithTab = tabId && isContentScriptSupportedUrl(tabUrl);

      if (canCommunicateWithTab) {
        try {
          const status = await Browser.tabs.sendMessage(tabId, {
            type: "getStatus",
          });

          if (status === "idle") {
            // Tab is idle - check if we have any bots to show dashboard
            const bots = await getAllBots("", SYSTEM_USER_ID, "");
            if (bots?.data?.length > 0) {
              return navigate("/dashboard", { state: routerState, replace: true });
            } else {
              // No bots exist - clear any stale localStorage data
              clearEntityStorage();
              return navigate("/letsExplore", { state: routerState, replace: true });
            }
          } else {
            // Tab has an active extension status (recording, playing, etc.)
            switchStatus(status);
            return;
          }
        } catch {
          // Content script may not be loaded yet (e.g., page just opened)
          // Fall through to bot check below
        }
      }

      // Cannot communicate with tab - check for existing bots
      try {
        const bots = await getAllBots("", SYSTEM_USER_ID, "");
        if (bots?.data?.length > 0) {
          return navigate("/dashboard", { state: routerState, replace: true });
        }
      } catch (error) {
        console.warn('Failed to fetch bots:', error);
      }

      // No bots exist - clear any stale localStorage data
      clearEntityStorage();
      return navigate("/letsExplore", { state: routerState, replace: true });
    }

    handleNavigation();
  }, [navigate, setSelectValues]);

  return <Splash delay />;
}
