import { motion } from "framer-motion";
import Logo from "../components/Logo";

/**
 * Splash screen displayed when opening the Popup window.
 */
export default function Splash({ delay = false }: { delay?: boolean }) {
  return (
    <motion.div
      key="splash"
      className="splash"
      initial={{ height: "100vh", opacity: 1 }}
      animate={delay ? false : { height: "56px", opacity: 0 }}
      transition={{ ease: "easeInOut", duration: 0.5, times: [1] }}
    >
      <Logo />
    </motion.div>
  );
}
