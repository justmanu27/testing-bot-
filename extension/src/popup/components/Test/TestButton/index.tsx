import { useContext } from "react";

import { motion } from "framer-motion";
import Browser from "webextension-polyfill";
import { storage } from "webextension-polyfill";

import StartRecordingIcon from "@assets/buttonsIcons/startRecording.svg";
import StopRecordingIcon from "@assets/buttonsIcons/stopRecording.svg";
import useRunTest from "@hooks/useRunTest";
import { useStopTestRunMutation } from "@lib/TestRun";
import { useGetVariantsOfTest } from "@lib/Variant";

import {
  generateTabId,
  safelyRemoveTab,
} from "../../../../utils";
import { selectContext } from "../../../context/selectValuesContext";

function FadeInOutMotion({
  children,
  id,
}: {
  children: React.ReactNode;
  id: string | undefined;
}) {
  return (
    <motion.div
      key={id}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5, ease: "easeInOut" }}
      className="flex"
    >
      {children}
    </motion.div>
  );
}

export default function TestButton({
  test,
  testRunId,
  status,
}: {
  status?: TestStatus;
  testRunId?: string;
  test: Test;
}) {
  const { selectValues } = useContext(selectContext);

  const isRunning = status === "Running";
  const Icon = isRunning ? <StopRecordingIcon /> : <StartRecordingIcon />;

  const AnimatedIcon = (
    <FadeInOutMotion id={`${test.id}`}>{Icon}</FadeInOutMotion>
  );

  const { disabled, runTest } = useRunTest();
  const { data: variants, isPending: gettingVariants } = useGetVariantsOfTest(
    test.id
  );

  const { mutateAsync: stopTestRun, isPending: stoppingVariantRun } =
    useStopTestRunMutation(test.id);

  const buttonDisabled =
    !selectValues.environmentsId ||
    disabled ||
    stoppingVariantRun ||
    gettingVariants ||
    testRunId === "new";

  async function handleRunTest() {
    console.log("Running test", variants?.data);
    runTest(variants?.data, test);
  }

  async function handleStopRecording() {
    if (testRunId) await stopTestRun(testRunId);
    const { tabsDictionary } = await storage.local.get("tabsDictionary");

    Browser.runtime.sendMessage({
      type: "testRunStopped",
      test,
      testRunId
    })

    for (const variant of variants?.data || []) {
      for (let i = 1; i <= test.iteration_count; i++) {
        const variantTabId = generateTabId(variant.id, i);

        const { id: tabId } = tabsDictionary[variantTabId] ?? {};
        if (tabId) {
          // CAVEAT: Need to wait for the tab before sending the message, so the background script can check the queue.
          await safelyRemoveTab(tabId);
        }

        Browser.runtime.sendMessage({
          type: "testVariantRunStopped",
          test,
          testRunId,
          variantTabId,
          tabId
        });
      }
    }
  }
  return (
    <button
      className={
        buttonDisabled ? "disabled" : "transition-child-path hoverPrimary"
      }
      onClick={isRunning ? handleStopRecording : handleRunTest}
      disabled={buttonDisabled}
    >
      {AnimatedIcon}
    </button>
  );
}
