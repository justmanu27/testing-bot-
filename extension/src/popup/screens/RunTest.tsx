import { motion } from "framer-motion";
import { useLocation } from "react-router-dom";
import { tabs } from "webextension-polyfill";

import ReloadIcon from "@assets/buttonsIcons/reload.svg";
import Button from "@components/Button";

import { getCurrentActiveTab, getLocalStorage } from "../../utils";
import useRunTest from "../hooks/useRunTest";
import Splash from "./Splash";

/**
 * Screen to run a test after recording it (it's usually open after 'RecordComplete').
 */
export default function RunTest() {
  const { runTest, disabled } = useRunTest();

  const { state } = useLocation();

  async function handleRunTest() {
    const variant = getLocalStorage("variant") as Variant | undefined;
    const test = getLocalStorage("test") as Test | undefined;

    const { id } = await getCurrentActiveTab();
    if (!id || !test) return;

    runTest(variant ? [variant] : undefined, test, {
      active: true,
      shouldRemoveAfter: false,
    });
    tabs.sendMessage(id, { type: "setStatus", status: "idle" }).catch((error) => {
      console.warn('Failed to set tab status to idle:', error);
    });
  }

  return (
    <>
      {state?.showSplash ? <Splash key="RunTest" /> : null}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{
          duration: 0.5,
          ease: "easeInOut",
          delay: state?.showSplash ? 0.25 : 0,
        }}
        exit={{
          opacity: 0,
          transition: { duration: 0.5, ease: "easeInOut" },
        }}
      >
        <p className="mb-16">
          Now that we have a Baseline conversation to compare with,
          <br />
          we can replay the actions you took and compare the different responses <br />
          with the original in quality and content!
          <br />
          <br />
          Let's try replaying the conversation! Click the below <br />
          button and watch as the Test replays.
        </p>
      </motion.div>
      <div className="btn-container">
        <motion.div
          initial={
            state?.showSplash ? { opacity: 0 } : { scaleX: 1, opacity: 0.8 }
          }
          animate={{ scaleX: 1, opacity: 1 }}
          transition={{
            duration: 0.25,
            ease: "easeInOut",
            delay: state?.showSplash ? 0.25 : 0,
          }}
          exit={{
            opacity: 0,
            transition: { duration: 0.5, ease: "easeInOut" },
          }}
        >
          <Button
            button={{
              icon: <ReloadIcon />,
              onClick: handleRunTest,
              className: disabled ? "disabled" : "",
            }}
            text="Run Test"
            variant="primary"
          />
        </motion.div>
      </div>
    </>
  );
}
