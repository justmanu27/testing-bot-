import clsx from "clsx";

import styles from "./progressDots.module.css";

export default function ProgressDots({
  length,
  currentStep,
}: {
  length: number;
  currentStep: number;
}) {
  return (
    <div className="flex gap-6">
      {Array.from({ length }).map((_, index) => (
        <div
          key={index}
          className={clsx(styles.dot, {
            [styles.current]: currentStep === index,
          })}
        />
      ))}
    </div>
  );
}
