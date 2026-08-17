import clsx from "clsx";

import circleStyle from "../../components/Test/Circle/circle.module.css";
import testStyle from "../../components/Test/test.module.css";

export function DashboardSkeleton() {
  return (
    <div className="dashboard">
      <TestSkeleton />
      <TestSkeleton />
      <TestSkeleton />
      <TestSkeleton />
    </div>
  );
}

export function TestSkeleton() {
  return (
    <div className={testStyle.test} style={{ height: "42px" }}>
      <CircleSkeleton className="circleInMiddle" />
      <p
        className="skeleton"
        style={{
          width: "250px",
          height: "12px",
          borderRadius: "4px",
          marginRight: "auto",
        }}
      />
      <CircleSkeleton />
    </div>
  );
}

export function CircleSkeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton", className, circleStyle.circle)} />;
}

export function SelectSkeleton() {
  return (
    <>
      <div
        className="skeleton"
        style={{ width: "100%", height: "30px", borderRadius: "8px" }}
      />
      <div
        className="skeleton"
        style={{ width: "100%", height: "30px", borderRadius: "8px" }}
      />
      <div
        className="skeleton"
        style={{ width: "100%", height: "30px", borderRadius: "8px" }}
      />
    </>
  );
}
