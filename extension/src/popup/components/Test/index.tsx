import { Tooltip } from "antd";

import Circle from "./Circle";
import styles from "./test.module.css";
import TestButton from "./TestButton";

export default function Test({
  name,
  envId,
  test,
}: {
  name: string;
  envId?: string;
  test: Test;
}) {
  const testRun = test.recent_test_runs?.[0];

  return (
    <div className={styles.test}>
      <div className="flex gap-12">
        <Tooltip
          color="var(--text-color)"
          placement="topLeft"
          arrow={{ pointAtCenter: true }}
          title={!envId ? "Choose an Environment" : (testRun?.status === "Running" ? "Stop Test" : "Run Test")}
        >
          <>
            <TestButton
              test={test}
              status={testRun?.status}
              testRunId={testRun?.id}
            />
          </>
        </Tooltip>
        <p>{name}</p>
      </div>
      {testRun && envId ? (
        <Circle status={testRun.status} />
      ) : // : isTestRunsPending ? (
        //   <CircleSkeleton />
        // )
        null}
    </div>
  );
}
