import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import Browser from "webextension-polyfill";

import { getCurrentActiveTab, getLocalStorage, setLocalStorage } from "../../utils";
import { tabs } from "webextension-polyfill";
import Button from "../components/Button";
import Input from "../components/Input";
import { useBaselineMutation } from "../lib/Baseline";
import { useBotMutation, getAllBots } from "../lib/Bots";
import { useEnvironmentMutation, getEnvironmentsOfBot } from "../lib/Environments";
import { useSuiteMutation, getSuitesOfBot } from "../lib/Suites";
import { useTestMutation, getTestName } from "../lib/Test";
import { useVariantMutation } from "../lib/Variant";
import Splash from "./Splash";

// Single-tenant mode: fixed system user
const SYSTEM_USER_ID = "system";

/**
 * Clears all entity-related localStorage data.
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
 * Screen displayed after the user stops a recording (it's opened after the 'Recording' screen).
 */
export default function () {
  const navigate = useNavigate();
  const { state } = useLocation();

  const { isPending: variantPending } = useVariantMutation();
  const { isPending: baselinePending } = useBaselineMutation();

  const [testName, setTestName] = useState("");
  const [isCreatingEntities, setIsCreatingEntities] = useState(false);
  const [entitiesReady, setEntitiesReady] = useState(false);

  const to = "/dashboard";
  const animate = false;

  const { mutate: mutateTest, isPending: testPending } = useTestMutation(
    testName,
    to
  );

  const { mutateAsync: createBot } = useBotMutation();
  const { mutateAsync: createEnvironment } = useEnvironmentMutation();
  const { mutateAsync: createSuite } = useSuiteMutation();

  // Create bot, suite, and environment if they don't exist in the DATABASE
  // This handles stale localStorage data from database resets
  useEffect(() => {
    async function ensureEntitiesExist() {
      setIsCreatingEntities(true);

      try {
        const token = "";

        // Step 1: Check if any bots exist in the database
        const botsResponse = await getAllBots(token, SYSTEM_USER_ID, "");
        const existingBots = botsResponse?.data || [];

        let bot;
        if (existingBots.length > 0) {
          // Use the first existing bot
          bot = existingBots[0];
          setLocalStorage("bot", bot);
        } else {
          // No bots exist - clear stale localStorage and create fresh
          clearEntityStorage();
          bot = await createBot();
        }

        // Step 2: Check if suite exists for this bot
        let suite;
        try {
          const suitesResponse = await getSuitesOfBot(token, bot.id);
          const existingSuites = suitesResponse?.data || [];
          if (existingSuites.length > 0) {
            suite = existingSuites[0];
            setLocalStorage("suite", suite);
          } else {
            suite = await createSuite(bot.id);
          }
        } catch {
          // Suite fetch failed (404) - create new suite
          suite = await createSuite(bot.id);
        }

        // Step 3: Check if environment exists for this bot
        let environment;
        try {
          const envsResponse = await getEnvironmentsOfBot(token, bot.id);
          const existingEnvs = envsResponse?.data || [];
          if (existingEnvs.length > 0) {
            environment = existingEnvs[0];
            setLocalStorage("environment", environment);
          } else {
            environment = await createEnvironment(bot.id);
          }
        } catch {
          // Environment fetch failed (404) - create new environment
          environment = await createEnvironment(bot.id);
        }

        setEntitiesReady(true);
      } catch (error) {
        console.error("Error ensuring entities exist:", error);
      } finally {
        setIsCreatingEntities(false);
      }
    }

    ensureEntitiesExist();
  }, [createBot, createEnvironment, createSuite]);

  // Fetch suggested test name once entities are ready
  useEffect(() => {
    if (!entitiesReady) return;

    const fetchData = async () => {
      const { id } = await getCurrentActiveTab();
      if (!id) return;

      const token = "";

      try {
        const replay_json = await tabs.sendMessage(id, {
          type: 'getReplayJson',
        });

        const response = await tabs.sendMessage(id, { type: "getSuiteId" })
        const suiteId = response || getLocalStorage("suite")?.id || null;
        const result = await getTestName(token, replay_json, suiteId);

        return result.name;

      } catch (error) {
        // Content script may not be loaded - this can happen on restricted pages
        console.warn('Could not communicate with tab to get test name:', error);
        return;
      }
    };

    // call async function and set state when promise resolves
    fetchData().then(result => {
      if (typeof result === "string") {
        setTestName(result);
      }
    });
  }, [entitiesReady]);


  async function handleRecordingComplete() {
    try {
      console.log("handleRecordingComplete");
      mutateTest();
      to.endsWith("runTest") && navigate(to);
      const { id } = await getCurrentActiveTab();
      if (id) {
        Browser.tabs
          .sendMessage(id, {
            type: "setStatus",
            status: (to as string) === "/runTest" ? "shouldRunTest" : "idle",
          })
          .catch((error) => {
            console.error('Failed to set tab status after recording complete:', error);
          });

        Browser.tabs
          .sendMessage(id, {
            type: "closeOverlays"
          })
          .catch((error) => {
            console.error('Failed to close overlays in tab:', error);
          });
      }

    } catch (error) {
      console.log(`Error creating test: ${error}`);
    }
  }

  return (
    <>
      {state?.showSplash ? <Splash key="recordComplete" /> : null}
      <motion.div
        exit={
          animate
            ? {}
            : {
              opacity: 0,
              transition: { ease: "easeInOut", duration: 0.5 },
            }
        }
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: state?.showSplash ? 0.25 : 0 }}
      >
        <motion.div
          initial={{ opacity: 0, y: 25 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.5,
            ease: "easeInOut",
            delay: state?.showSplash ? 0.25 : 0,
          }}
        >
          <h1 className="mb-8">Recording Complete!</h1>
          <p className="mb-16">What should we name this Test?</p>
        </motion.div>
        <Input
          input={{
            style: { width: "300px" },
            placeholder: "Loading Recommendation...",
            value: testName,
            onChange: (e) => setTestName(e.target.value),
          }}
        />
        <motion.div
          className="btn-container"
          exit={
            animate
              ? {
                y: 15,
                scaleX: 1.3,
                transition: { duration: 0.25, ease: "easeInOut" },
              }
              : {}
          }
        >
          <Button
            button={{
              onClick: handleRecordingComplete,
              className:
                testPending || variantPending || baselinePending || isCreatingEntities || !entitiesReady
                  ? "disabled"
                  : "",
              disabled: isCreatingEntities || !entitiesReady,
            }}
            text={isCreatingEntities ? "Setting up..." : "Done"}
            variant="primary"
          />
        </motion.div>
      </motion.div>
    </>
  );
}
