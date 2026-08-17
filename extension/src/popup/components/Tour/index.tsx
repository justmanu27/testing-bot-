import { useContext, useState } from "react";

import clsx from "clsx";
import { motion } from "framer-motion";

import CloseIcon from "@assets/buttonsIcons/close.svg";

import { modalContext } from "../../context/modalContext";
import Button from "../Button";
import ProgressDots from "./ProgressDots";
import styles from "./tour.module.css";

type Steps = {
  title: string;
  description: string;
  coords: {
    x: string;
    y: string;
  };
  tooltip: {
    position?: "top" | "bottom";
    coords: {
      x: string;
    };
  };
}[];

export default function Tour({ steps }: { steps: Steps }) {
  const { closeModal: closeTheModal } = useContext(modalContext);
  async function closeModal() {
    closeTheModal();
  }

  const [index, setIndex] = useState(0);
  const step = steps[index];
  const isLastStep = index === steps.length - 1;

  return (
    <motion.div
      // transition={{ duration: 0.5, ease: "easeInOut" }}
      className={clsx(styles.tour)}
      style={{
        x: step.coords.x,
        y: step.coords.y,
      }}
    >
      <div className="flex justify-between w-full">
        <h2 className={styles.tour__title}>{step.title}</h2>
        <CloseIcon className={styles.closeIcon} onClick={closeModal} />
      </div>
      <p className={styles.tour__description}>{step.description}</p>
      <div className="flex justify-between w-full">
        <ProgressDots length={steps.length} currentStep={index} />
        <div className="btn-container gap-8 mt-0 justify-end">
          {/* <div ref={scope} className="btn-container gap-8 mt-0 justify-end"> */}
          {index > 0 ? (
            <Button
              text="Previous"
              button={{
                onClick: () => setIndex(index - 1),
                size: "small",
              }}
            />
          ) : null}

          <Button
            text={isLastStep ? "Finish" : "Next"}
            variant="primary"
            button={{
              onClick: () => (isLastStep ? closeModal() : setIndex(index + 1)),
              size: "small",
            }}
          />
        </div>
      </div>
      <motion.div
        className={styles["tour-tooltip"]}
        // transition={{ duration: 0.5, ease: "easeInOut" }}
        style={{
          x: step.tooltip.coords.x,
          top: step.tooltip.position === "bottom" ? "100%" : "auto",
          bottom: step.tooltip.position === "top" ? "100%" : "auto",
          rotate: step.tooltip.position === "top" ? "180deg" : 0,
        }}
      />
    </motion.div>
  );
}
