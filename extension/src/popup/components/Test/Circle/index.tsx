import { Tooltip } from "antd";
import clsx from "clsx";
import { Oval } from "react-loader-spinner";

// import Tooltip from "../../Tooltip";
import styles from "./circle.module.css";

const testColor = {
  Pass: ["#54CA6E", "Pass"],
  Fail: ["#E1654A", "Fail"],
  Running: ["#388AEB", "Running"],
  Mixed: ["#E7C200", "Mixed"],
  Error: ["#E7C200", "Error"],
  Stopped: ["#5F676E", "Stopped"],
};

export default function Circle({ status }: { status: TestStatus }) {
  const [color, title] = testColor[status];

  if (!testColor[status]) throw new Error(`Invalid status: ${status}`);

  return (
    <>
      <Tooltip title={title} color="var(--text-color)">
        {status === "Running" ? (
          <div>
            <Oval
              height={14}
              width={14}
              color={color}
              strokeWidth={10}
              secondaryColor="rgba(0, 0, 0, 0.06)"
            />
          </div>
        ) : (
          <div style={{ background: color }} className={clsx(styles.circle)} />
        )}
      </Tooltip>
    </>
  );
}
