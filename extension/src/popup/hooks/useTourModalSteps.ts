/**
 * Defines the steps for the "Show tips" feature.
 */
interface TestDataResult {
  data: Test[];
}

export default function useTourModalSteps(
  showSelectContainer: boolean,
  testData: TestDataResult | undefined
) {
  const steps = [
    {
      title: "Product Tour",
      description: "Click to record a new Test.",
      coords: { x: "24px", y: "184px" },
      tooltip: {
        position: "bottom" as const,
        coords: { x: "82.5px" },
      },
    },
    {
      title: "Product Tour",
      description: "Run a single Test.",
      coords: { x: "24px", y: showSelectContainer ? "162px" : "128px" },
      tooltip: { position: "top" as const, coords: { x: "-3px" } },
    },
    {
      title: "Product Tour",
      description: "Status of the most recent Test Run.",
      coords: {
        x: testData?.data.length || 0 <= 3 ? "257px" : "244px",
        y: showSelectContainer ? "162px" : "128px",
      },
      tooltip: { position: "top" as const, coords: { x: "275px" } },
    },
    {
      title: "Product Tour",
      description: "Run all Tests in your Suite.",
      coords: { x: "256px", y: "184px" },
      tooltip: { position: "bottom" as const, coords: { x: "225px" } },
    },
    {
      title: "Product Tour",
      description: "View your full Dashboard.",
      coords: { x: "179px", y: "184px" },
      tooltip: { position: "bottom" as const, coords: { x: "133px" } },
    },
    {
      title: "Product Tour",
      description: "Click to re-open hints anytime.",
      coords: { x: "260px", y: "52px" },
      tooltip: { position: "top" as const, coords: { x: "282px" } },
    },
  ];

  return steps;
}
