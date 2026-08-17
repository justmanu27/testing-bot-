import { motion } from "framer-motion";
import { Link, useLocation } from "react-router-dom";

import Button from "../components/Button";
import Splash from "./Splash";

export default function ToStart() {
  const { state } = useLocation();

  return (
    <>
      {state?.showSplash ? <Splash key="letExplore" /> : null}
      <motion.div
        style={{ overflowX: "hidden" }}
        initial={{ y: 200, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{
          y: -25,
          opacity: 0,
        }}
        transition={{ duration: 0.5, ease: "easeInOut" }}
      >
        <p>
          Before we start, let's make sure you're on the right page. <br /> <br />
          If you aren't on your chatbot's website right now, navigate <br />
          there and then re-open this extension to record your first Test.
        </p>
        <div className="btn-container">
          <Link to="/startRecording" replace>
            <Button text="I'm on my chatbot's website!" variant="primary" />
          </Link>
        </div>
      </motion.div>
    </>
  );
}