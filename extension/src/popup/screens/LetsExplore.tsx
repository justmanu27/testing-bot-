import { motion } from "framer-motion";
import { Link, useLocation } from "react-router-dom";

import Button from "../components/Button";
import Splash from "./Splash";

/**
 * Screen to welcome users after they install the extension.
 */
export default function LetsExplore() {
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
        <h1>Welcome to bottest.ai!</h1>
        <p>
          Let's get started on your journey to better chatbot testing.
        </p>
        <div className="btn-container">
          <Link to="/toStart" replace>
            <Button text="Let's Go" variant="primary" />
          </Link>
        </div>
      </motion.div>
    </>
  );
}
