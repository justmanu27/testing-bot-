import { useEffect } from "react";

import { motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";
import Browser from "webextension-polyfill";

import Splash from "./Splash";

/**
 * Progress screen displayed to users when the open the popup screen on a tab where a test is playing.
 */
export default function TestRunning() {
  const { state } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    function listenForStatusChange(message: StatusChangeMessage) {
      if (
        message.type === "statusChange" &&
        message.status === "stoppedPlaying"
      ) {
        return navigate("/testComplete", { replace: true });
      }
    }
    Browser.runtime.onMessage.addListener(listenForStatusChange);
  }, [navigate]);

  return (
    <>
      {state?.showSplash ? <Splash key="testRunning" /> : null}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{
          ease: "easeInOut",
          duration: 0.5,
          delay: state?.showSplash ? 0.25 : 0,
        }}
        exit={{ opacity: 0, transition: { duration: 0.5, ease: "easeInOut" } }}
      >
        <h1 className="mb-8">Running Test</h1>
        <p>The Test is now running, let the conversation play out.</p>
      </motion.div>
    </>
  );
}
