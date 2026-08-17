import { motion } from "framer-motion";
import { Link, useLocation } from "react-router-dom";
import Browser from "webextension-polyfill";

import HomeIcon from "@assets/buttonsIcons/homeIcon.svg";

import { getCurrentActiveTab } from "../../utils";
import Button from "../components/Button";
import Splash from "./Splash";

/**
 * Screen displayed when the user open the popup screen on a tab that was opened to run a test, and this test
 * has finished playing (it's opened after the 'TestRunning' screen).
 *
 * HOWEVER, since the tab is closed as soon as the test stops playing, the user can't interact with
 * this screen, so maybe we should remove it.
 */
export default function TestComplete() {
  const { state } = useLocation();

  return (
    <>
      {state?.showSplash ? <Splash key="testComplete" /> : null}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{
          duration: 0.5,
          ease: "easeInOut",
          delay: state?.showSplash ? 0.25 : 0,
        }}
        exit={{ opacity: 0, transition: { duration: 0.5, ease: "easeInOut" } }}
      >
        <p className="mb-16px">
          Your conversation has finished replaying!
          <br />
          <br />
          I've compared the full conversation to the baseline we set up,
          <br /> to check for deviations in the bot's behavior or any other
          differences.
          <br />
          <br />
          Let's take a look at the Test Run results:
        </p>
        <div className="btn-container">
          <Link to="/dashboard" replace>
            <Button
              text="Take me to my dashboard"
              variant="primary"
              button={{
                icon: <HomeIcon />,
                onClick: async () => {
                  const { id } = await getCurrentActiveTab();
                  if (!id) return;
                  Browser.tabs
                    .sendMessage(id, {
                      type: "setStatus",
                      status: "idle",
                    })
                    .catch((error) => {
                      console.error('Failed to set tab status to idle:', error);
                    });
                },
              }}
            />
          </Link>
        </div>
      </motion.div>
    </>
  );
}
