import { Dialog, Flex } from "@radix-ui/themes";
import React, { useState, useEffect } from "react";
import CustomButton from "../../../elements/button";
import { SuiteType, EnvironmentType, SuiteRunType, TestType } from "../../../utils/typesInterface";
import { Cloud, AppWindow, StopCircle, RefreshCw, CircleHelp } from "lucide-react";
import Image from "next/image";
import { extensionRunTests, extensionStopTests } from "../../../utils/extension";
import { useApi } from "../../../hooks/useApi";
import useSuiteRuns from "../../../hooks/useSuiteRuns";
import * as Tooltip from "@radix-ui/react-tooltip";

interface ModalProps {
  selectedSuite: SuiteType;
  selectedEnvironment: EnvironmentType;
  refreshTestData: (callback: () => void) => void;
  testData: TestType[] | null;
  suiteRunData: SuiteRunType[];
}

const RunSuiteButton: React.FC<ModalProps> = ({
  selectedSuite,
  selectedEnvironment,
  refreshTestData,
  testData,
  suiteRunData,
}: ModalProps) => {
  const { request } = useApi();
  // Hardcoded values after multi-tenancy removal
  const getToken = async () => "";
  const orgRole: string = "org:admin";
  const { executeSuiteRun } = useSuiteRuns();

  const [isSuiteRunModalOpen, setIsSuiteRunModalOpen] = useState<boolean>(false);
  const [runStopSuiteButtonLoading, setRunStopSuiteButtonLoading] = useState<string | null>(null);
  const [maxReplayTabs, setMaxReplayTabs] = useState<number>(10);


  const handleRunSuiteLocal = async () => {
    if (!testData) return;

    setRunStopSuiteButtonLoading("Starting Suite Run...");

    // create a new Suite run
    const response = await request({
      url: `/v1/suite_runs`,
      method: "POST",
      data: {
        suite_id: selectedSuite?.id,
        environment_id: selectedEnvironment?.id,
        initiation_type: "Manual"
      },
    });
    const suiteRunId = response.id;

    const token = await getToken();
    extensionRunTests(token, (selectedEnvironment as EnvironmentType), testData, suiteRunId, (selectedSuite as SuiteType), maxReplayTabs);

    // refresh the test data after 2 seconds
    setTimeout(() => {
      refreshTestData(() => {
        setRunStopSuiteButtonLoading(null);
      });
    }, 2000);
  }

  const handleStopSuiteRun = async () => {
    if (!testData) return;

    setRunStopSuiteButtonLoading("Stopping Suite Run...");

    // stop the suite run
    await request({
      url: `/v1/suite_runs/${suiteRunData[0]?.id}/stop`,
      method: "POST",
    });

    const token = await getToken();
    extensionStopTests(token, (selectedEnvironment as EnvironmentType), testData, (selectedSuite as SuiteType));

    // refresh the test data
    refreshTestData(() => {
      setRunStopSuiteButtonLoading(null);
    });
  }

  const handleRunSuiteCloud = async () => {
    if (!selectedSuite?.id || !selectedEnvironment?.id) return;

    setRunStopSuiteButtonLoading("Suite Run Queued...");

    await executeSuiteRun(selectedSuite?.id, selectedEnvironment?.id, maxReplayTabs);

    refreshTestData(() => {
      setRunStopSuiteButtonLoading(null);
    });
  };

  const handleButtonClick = () => {
    if (suiteRunData && suiteRunData[0]?.status === "Running") {
      handleStopSuiteRun();
    } else {
      setIsSuiteRunModalOpen(true);
    }
  }

  const options = [{
    name: "In Browser with Chrome Extension",
    icon: <AppWindow />,
    description: "Execute the Suite Run in browser using the bottest.ai Chrome Extension.",
    onClick: handleRunSuiteLocal,
    image: <Image src="/assets/runSuiteVisuals/browser.svg" alt="chrome extension" width={0} height={0} sizes="100vw" style={{ width: "100%", height: "auto" }} />

  }, {
    name: "With the Puppeteer Worker",
    icon: <Cloud />,
    description: "Execute the Suite Run remotely with the Puppeteer Worker.",
    onClick: handleRunSuiteCloud,
    image: <Image src="/assets/runSuiteVisuals/cloud.svg" alt="cloud" width={0} height={0} sizes="100vw" style={{ width: "100%", height: "auto" }} />
  }]

  useEffect(() => {
    if (suiteRunData.length > 0) {
      setMaxReplayTabs(suiteRunData[0]?.concurrency_limit || 10);
    } else {
      setMaxReplayTabs(10);
    }
  }, [suiteRunData.length]);

  return (
    <>
      <CustomButton
        color="blue"
        variant="solid"
        svgIcon={suiteRunData && suiteRunData[0]?.status === "Running" ? <StopCircle size={17} /> : <RefreshCw size={17} />}
        isPrimary
        disabled={orgRole === "org:viewer" || !!runStopSuiteButtonLoading || (selectedEnvironment as EnvironmentType)?.status != "Active"}
        onClick={handleButtonClick}
      >
        {runStopSuiteButtonLoading ? runStopSuiteButtonLoading : suiteRunData && suiteRunData[0]?.status === "Running" ? "Stop Suite" : "Run Suite"}
      </CustomButton>
      {isSuiteRunModalOpen && (
        <Dialog.Root open={isSuiteRunModalOpen} onOpenChange={setIsSuiteRunModalOpen}>
          <Dialog.Content maxWidth={"60vw"} aria-describedby={undefined}>
            <Dialog.Title></Dialog.Title>
            <div className="flex flex-col px-4 pt-4 w-full justify-center items-center text-sm">
              <div className="font-semibold flex items-center gap-1">
                Set Concurrency Limit
                <Tooltip.Provider skipDelayDuration={100}>
                  <Tooltip.Root delayDuration={100}>
                    <Tooltip.Trigger asChild>
                      <CircleHelp size={16} className="cursor-pointer opacity-80 hover:opacity-100 transition-all duration-200" />
                    </Tooltip.Trigger>
                    <Tooltip.Portal>
                      <Tooltip.Content
                        className="TooltipContent"
                        sideOffset={5}
                      >
                        Set the maximum number of concurrent tabs allowed open at once for the Suite Run.
                        <Tooltip.Arrow className="TooltipArrow" />
                      </Tooltip.Content>
                    </Tooltip.Portal>
                  </Tooltip.Root>
                </Tooltip.Provider>
              </div>
              <input
                className="w-1/4 outline-none dark:bg-transparent border border-[#d2cdcd] rounded-md py-1 px-2"
                type="number"
                placeholder="10"
                name="concurrency_limit"
                value={maxReplayTabs || ""}
                onChange={(e) => {
                  setMaxReplayTabs(Number(e.target.value));
                }}
                min="1"
              />
            </div>

            <div className="flex space-x-4 p-4">
              {options.map((option) => (
                <Dialog.Close key={option.name}>
                  <button
                    key={option.name}
                    className="rounded-lg border border-black/20 dark:border-white/20 hover:border-black/30 dark:hover:border-white/30 hover:shadow-md w-full flex space-y-4 flex-col items-center justify-center p-4 transition-all duration-200 group"
                    onClick={option.onClick}
                  >
                    <div className="text-black dark:text-white font-normal flex items-center gap-2">
                      <div className="text-black/60 dark:text-white/60">
                        {option.icon}
                      </div>
                      <div className="text-black/80 dark:text-white/80 group-hover:text-black dark:group-hover:text-white transition-all duration-200">
                        {option.name}
                      </div>
                    </div>
                    <div className="opacity-80 group-hover:opacity-100 transition-all duration-200 p-8 max-w-[400px]">
                      {option.image}
                    </div>
                    <div className="text-sm font-light text-center">
                      {option.description}
                    </div>
                  </button>
                </Dialog.Close>
              ))}
            </div>

            <div className="border-t border-[#f5f5f5] dark:border-t  dark:border-[#434447]">
              <Flex gap="3" py={"3"} px={"3"} justify="end">
                <Dialog.Close>
                  <CustomButton onClick={() => { }} variant="outline" color="gray" className="dark:text-white">
                    Cancel
                  </CustomButton>
                </Dialog.Close>
              </Flex>
            </div>
          </Dialog.Content>
        </Dialog.Root>
      )}
    </>
  );
};

export default RunSuiteButton;