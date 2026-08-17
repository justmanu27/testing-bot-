import { motion } from "framer-motion";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Browser from "webextension-polyfill";

import StopRecordingIcon from "@assets/buttonsIcons/stopRecording.svg";

import {
  getCurrentActiveTab,
  getLocalStorage,
  setLocalStorage,
} from "../../utils";
import Button from "../components/Button";
import { useBotMutation } from "../lib/Bots";
import { useEnvironmentMutation } from "../lib/Environments";
import { useSuiteMutation } from "../lib/Suites";
import Splash from "./Splash";

/**
 * Screen displayed when the user is recording a test. It's usually displayed after the 'StartRecording' screen.
 */
export default function Recording() {
  const botStorage = getLocalStorage("bot");

  const navigate = useNavigate();
  const { state } = useLocation();

  const { mutate: createEnvironment, isPending: environmentPending } =
    useEnvironmentMutation();

  const { mutate: createSuite, isPending: suitePending } = useSuiteMutation();

  const { mutateAsync: createBot, isPending: botPending } = useBotMutation();

  async function cancelRecording() {
    const [tab] = await Browser.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab || !tab.id) return;
    Browser.tabs
      .sendMessage(tab.id, { type: "cancelRecording" })
      .catch((error) => {
        console.error('Failed to cancel recording on tab:', error);
      });

    return navigate("/startRecording", {
      replace: true,
      state: state?.from === "dashboard" ? state : null,
    });
  }

  async function handleStopRecording() {
    try {
      const { id } = await getCurrentActiveTab();
      if (!id) return;

      Browser.tabs
        .sendMessage(id, { type: "stopRecording" })
        .catch((error) => {
          console.error('Failed to stop recording on tab:', error);
        });

      if (!botStorage?.id) {
        const bot = await createBot();
        createEnvironment(bot.id, {
          onSuccess: (environment) => setLocalStorage("environment", environment),
        });
        createSuite(bot.id, {
          onSuccess: (suite) => setLocalStorage("suite", suite),
        });
      }

      navigate("/recordComplete", {
        replace: true,
        state: state?.from === "dashboard" ? state : null,
      });
    } catch (error) {
      console.log("Error creating a bot", error);
    }
  }

  return (
    <>
      {state?.showSplash ? <Splash key="recording" /> : null}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{
          ease: "easeInOut",
          duration: 0.25,
          delay: state?.showSplash ? 0.25 : 0,
        }}
        exit={{ opacity: 0, transition: { ease: "easeInOut", duration: 0.5 } }}
      >
        <h1 className="mb-8">Recording!</h1>
        <p className="mb-16">
          When you finish your conversation,
          <br />
          press the Stop Recording button to let me know!
        </p>

        <div className="btn-container">
          <Button
            button={{
              icon: <StopRecordingIcon />,
              onClick: handleStopRecording,
              className:
                environmentPending || suitePending || botPending
                  ? "disabled"
                  : "",
            }}
            variant="primary"
            text="Stop Recording"
          />

          <Link
            to="/startRecording"
            replace
          >
            <Button text="Cancel" button={{ onClick: cancelRecording }} />
          </Link>
        </div>
      </motion.div>
    </>
  );
}
