import type { ReactNode } from "react";
import { useContext, useEffect } from "react";
import { createPortal } from "react-dom";

import { motion } from "framer-motion";

import { modalContext } from "../../context/modalContext";
import styles from "./modal.module.css";

interface ModalProps {
  children: ReactNode;
}

export default function Modal({ children }: ModalProps) {
  const { showModal } = useContext(modalContext);

  useEffect(() => {
    const root = document.querySelector("#root");
    root?.toggleAttribute("inert", showModal);
    return () => {
      root?.removeAttribute("inert");
    };
  }, [showModal]);

  return showModal
    ? createPortal(
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.5, delay: 1 }}
          className={styles.overlay}
        >
          {children}
        </motion.div>,
        document.body
      )
    : null;
}
