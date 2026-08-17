import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link, useLocation, useNavigate } from "react-router-dom";
import Browser from "webextension-polyfill";
import AppWindow from "@assets/buttonsIcons/appWindow.svg"
import Button from "@components/Button";
import { getLocalStorage, getCurrentActiveTab } from "../../utils";
import { useGetEnvironment } from "../lib/Environments";
import StartRecordingIcon from "@assets/buttonsIcons/startRecording.svg";
import { createNewTab, waitForTabToLoad } from "../../background/utils";

async function startRecordingHandler(initial: boolean = false) {
  try {
    const { id } = await getCurrentActiveTab();
    if (!id) return;

    // Try to send message to content script
    try {
      await Browser.tabs.sendMessage(id, { type: "record", initial });

      if (!initial) {
        window.close();
      }
    } catch (error) {
      // Content script not loaded - ask user to refresh the page
      console.error('Content script not loaded:', error);
      alert('Please refresh the page and try again. The extension needs to load on the page before recording.');
    }

  } catch (error) {
    console.log(`Failed to start recording: ${error}`);
  }
}

async function differentEnvironmentClickHandler(environment: Environment) {
  try {
    // Open tab
    const url = environment.url;
    const tab = await createNewTab(url, { active: false });
    if (tab && tab.id) {
      await waitForTabToLoad(tab.id);

      try {
        await Browser.tabs.sendMessage(tab.id, { type: "record" });
        // focus tab now that it is recording
        Browser.tabs.update(tab.id, { active: true });
      } catch (error) {
        console.error('Failed to start recording on different environment tab:', error);
        alert('Failed to start recording. Please try again.');
      }
    }
  } catch (error) {
    console.log(`Failed to start recording on a different environment: ${error}`);
  }
}

/**
 * Screen displayed when an user press the "Create new test button".
 *
 */
export default function StartRecording() {
  const { state } = useLocation();
  const navigate = useNavigate();

  const cachedEnvironment = getLocalStorage("environment");
  const { data: environment, isFetched: environmentFetched } = useGetEnvironment(cachedEnvironment?.id);

  const currentTab = getCurrentActiveTab();
  const [currentURL, setCurrentURL] = useState<string | undefined>("");

  currentTab.then((tab) => {
    if ('url' in tab) {
      setCurrentURL(tab.url);
    }
  });

  useEffect(() => {
    if (!environment || !currentURL) return;
    if (environment.url.replace(/\/+$/, '') === currentURL.replace(/\/+$/, '')) {
      navigate("/recording", {
        replace: true,
        state: state?.from === 'dashboard' ? state : null,
      });
      startRecordingHandler();
    }
  }, [environment, currentURL]);


  return (
    <motion.div
      style={{ overflowX: "hidden" }}
      initial={{ y: 25, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{
        opacity: 0,
      }}
      transition={{ duration: 0.25, ease: "easeInOut" }}
    >
      {state?.from === "dashboard" ? (
        <>
          {currentURL && environmentFetched && environment && !(environment.url.replace(/\/+$/, '') === currentURL.replace(/\/+$/, '')) ? (
            <>
              <h1 className="mb-8">
                You're on the wrong site!
              </h1>
              <p className="mb-16">
                You're on a different site than the URL of the currently selected Environment:
                <br />
                <span className="bold">
                  {environment.name} ({environment.url})
                </span>
              </p>
              <p>
                You can always create additional Environments from the {" "}
                <a href="https://bottest.ai/app/dashboard" target="_blank" className="underline">
                  Dashboard
                </a>.
              </p>
              <div className="btn-container mb-16">
                <Button
                  button={{
                    icon: <AppWindow />,
                    onClick: () => differentEnvironmentClickHandler(environment),
                  }}
                  variant="primary"
                  text={"Start Recording on " + environment.name}
                />
              </div>
              <div className="btn-container mb-16">
                <Link to="/dashboard" replace>
                  <Button text="Choose a different Environment" />
                </Link>
              </div>
            </>
          ) : (
            <>
              <div className="btn-container">
                <div
                  className="skeleton"
                  style={{ width: "200px", height: "40px", borderRadius: "8px", marginBottom: "16px" }}
                />
              </div>
              <div
                className="skeleton"
                style={{ width: "400px", height: "80px", borderRadius: "8px", marginBottom: "16px" }}
              />
              <div className="btn-container">
                <div
                  className="skeleton"
                  style={{ width: "150px", height: "40px", borderRadius: "8px", marginBottom: "32px" }}
                />
              </div>
            </>
          )}
        </>
      ) : (
        <>
          <h1 className="mb-8">
            Let's record your first Test!
          </h1>
          <p className="mb-16">
            Now that you're on your chatbot's website, you can start recording.
            <br />
            After you press Record, start talking to your chatbot, and I'll start
            <br />
            recording your actions to replay later.
            <br /> <br />
            <span className="bold">
              Once you're done, re-open the extension to stop recording.
            </span>
          </p>
          <div className="btn-container">
            <Link
              to="/recording"
              state={state?.from === "dashboard" ? state : null}
              replace
            >
              <Button
                button={{
                  icon: <StartRecordingIcon />,
                  onClick: () => startRecordingHandler(true),
                }}
                variant="primary"
                text="Record"
              />
            </Link>
          </div>
        </>
      )}
    </motion.div >
  );
}
