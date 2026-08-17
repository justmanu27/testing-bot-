"use client";
import React, { useContext } from "react";
import { Cog6ToothIcon, PlayCircleIcon, StopCircleIcon } from "@heroicons/react/24/outline";
import "react-loading-skeleton/dist/skeleton.css";
import { Box, Grid } from "@radix-ui/themes";
import * as Tooltip from "@radix-ui/react-tooltip";
import moment from "moment";
import { extensionRunTest, extensionStopTest } from "../../../utils/extension";
import { GlobalStateType, TestRunType, TestType, EnvironmentType, SuiteType } from "../../../utils/typesInterface";
import { getTestItemColorClass } from "../../../utils/statusColorClass";
import { GlobalStateContext } from "../../../globalState";

interface TestItemProps {
  specificTest: TestType;
  suite: SuiteType;
  environment: EnvironmentType;
  refreshTestData: () => void;
  setIsEditTestModalOpen: (isEditTestModalOpen: boolean) => void;
  setIsTestResultModalOpen: (isTestResultModalOpen: boolean) => void;
}

const TestItem = ({
  specificTest,
  environment,
  suite,
  refreshTestData,
  setIsEditTestModalOpen,
  setIsTestResultModalOpen,
}: TestItemProps) => {
  const { backgroundColor, text, icon } = getTestItemColorClass(specificTest?.status || "");
  // Hardcoded getToken after multi-tenancy removal
  const getToken = async () => "";
  const {
    setSelectedTestId,
    setSelectedTestRunId,
    setSelectedTestName,
    selectedEnvironment,
  } = useContext(GlobalStateContext) as GlobalStateType;
  const specificTestRun = specificTest?.test_runs?.[specificTest?.test_runs.length - 1];
  const isRunning = specificTest?.status === "Running" || specificTest?.status === "Evaluating"

  const onRunStopButtonPress = async () => {
    const token = await getToken();
    if (!selectedEnvironment?.id) return;

    if (isRunning) {
      extensionStopTest(token, environment, specificTest, suite);
    } else {
      extensionRunTest(token, environment, specificTest, suite, 5);
    }

    // refresh the test data to show running status
    refreshTestData();
  }


  return (
    <div className="w-full h-[110px] border border-[#dcdcdc] dark:border dark:border-[#434447] rounded-lg ">
      <Grid columns="7fr 8fr 5fr 4fr" gap="16px" className="h-full">
        <Box>
          <div className="h-full gap-2 flex flex-col justify-center px-5 ">
            <h1
              className={`text-black font-semibold font-poppin dark:text-white
                ${specificTest?.name?.length > 85
                  ? "text-xs xl:text-sm 2xl:text-base 4xl:text-lg"
                  : specificTest?.name?.length > 60
                    ? "text-sm xl:text-base 2xl:text-lg 4xl:text-xl"
                    : "text-lg"
                }`}
            >
              {specificTest?.name?.slice(0,
                window.innerWidth >= 2560 ? 200 :
                  window.innerWidth >= 1536 ? 120 :
                    window.innerWidth >= 1280 ? 100 :
                      window.innerWidth >= 1024 ? 80 :
                        window.innerWidth >= 768 ? 60 :
                          window.innerWidth >= 640 ? 40 : 30
              ) +
                (specificTest?.name?.length > (
                  window.innerWidth >= 2560 ? 200 :
                    window.innerWidth >= 1536 ? 120 :
                      window.innerWidth >= 1280 ? 100 :
                        window.innerWidth >= 1024 ? 80 :
                          window.innerWidth >= 768 ? 60 :
                            window.innerWidth >= 640 ? 40 : 30
                ) ? '...' : '')}
            </h1>
            {!specificTest?.full_run_enabled ? (
              <div className=" border border-[#d5d5d5] dark:border dark:border-[#434447] dark:text-white dark:bg-transparent  text-black text-sm font-normal font-poppin bg-[#fafafa] flex justify-center rounded-md  max-w-[190px] w-full py-0.5  ">
                Disabled in Suite Runs
              </div>
            ) : null}
          </div>
        </Box>
        <Box>
          <div className="flex flex-col h-full justify-center items-center">
            <div className="flex  gap-3 mb-3 ">
              {specificTest?.test_runs?.map((item: TestRunType, index: number) => (
                <div key={item.id}>
                  <Tooltip.Provider skipDelayDuration={100}>
                    <Tooltip.Root delayDuration={100}>
                      <Tooltip.Trigger asChild>
                        <div
                          onClick={() => {
                            setSelectedTestRunId(item?.id);
                            setSelectedTestId(specificTest?.id);
                            setSelectedTestName(specificTest?.name);
                            setIsTestResultModalOpen(true);
                          }}
                          key={index}
                          className={`w-4 h-4 lg:w-3 lg:h-3 xl:h-4 xl:w-4 rounded-full font-poppin cursor-pointer hover:border hover:border-[#388aeb]
                  ${item?.status === "Pass"
                              ? "bg-success"
                              : item?.status === "Mixed"
                                ? "bg-[#E7C200]"
                                : item?.status === "Fail"
                                  ? "bg-danger"
                                  : item?.status === "Error"
                                    ? "bg-[#9E0202]"
                                    : item?.status === "Running" || item?.status === "Evaluating"
                                      ? "bg-[#388aeb]"
                                      : item?.status === "Skipped"
                                        ? "bg-[#212427]"
                                        : item?.status === "Stopped"
                                          ? "bg-[#5F676E]"
                                          : ""
                            }`}
                        />
                      </Tooltip.Trigger>
                      <Tooltip.Portal>
                        <Tooltip.Content
                          className="TooltipContent text-[16px] dark:bg-white dark:text-black flex flex-col items-center justify-center"
                          sideOffset={5}
                        >
                          <div className="flex items-center gap-1">
                            {item?.status}
                            {item?.status === "Mixed" && (
                              <div className="text-sm">
                                ({Math.min(((item?.pass_rate || 0) * 100), 99).toFixed(0)}%)
                              </div>
                            )}
                          </div>
                          <span className="text-[10px]">
                            ({moment.utc(item?.created_at).local().format("M/D h:mm A")})
                          </span>
                          <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                        </Tooltip.Content>
                      </Tooltip.Portal>
                    </Tooltip.Root>
                  </Tooltip.Provider>
                </div>
              ))}
            </div>
            <div className="flex gap-12 xl:gap-14 lg:gap-10">
              <h3 className="text-[#909193] font-normal font-poppin">
                {"Older"}
              </h3>
              <h1 className="font-medium text-black text-sm dark:text-white font-poppin">
                {`Last ${specificTest?.test_runs?.length} runs`}
              </h1>
              <h3 className="text-[#909193] font-normal font-poppin">
                {"Newer"}
              </h3>
            </div>
          </div>
        </Box>
        <Box>
          <div className="h-full flex items-center justify-center">
            <div
              className={`w-[192px] h-[68px] pl-5 rounded-lg flex items-center justify-start gap-4 ${backgroundColor}`}
              style={{
                ...(["Running", "Evaluating"].includes(specificTestRun?.status || '') && {
                  background: `linear-gradient(to right, rgba(56, 138, 235, 0.2) ${Math.min(parseFloat(specificTestRun?.status_info || "0") * 100, 99).toFixed(0)}%, #D6E6F7 ${Math.min(parseFloat(specificTestRun?.status_info || "0") * 100, 99).toFixed(0)}%)`
                })
              }}
            >
              {icon}
              <div className="flex flex-col justify-start">
                <h1 className="text-black font-normal font-poppin text-sm flex items-center gap-1">
                  {specificTest?.status}
                  {specificTest?.status === "Mixed" && (
                    <div className="text-sm">
                      ({(Math.min((specificTestRun?.pass_rate || 0) * 100, 99)).toFixed(0)}%)
                    </div>
                  )}
                </h1>
                <h1
                  className={`${(text === "View full result" || text === "View error") &&
                    "font-semibold"
                    }  font-poppin text-sm`}
                >
                  <button
                    className="hover:underline text-black"
                    onClick={() => {
                      setSelectedTestRunId(specificTest?.testRunId ?? null);
                      setSelectedTestId(specificTest?.id ?? null);
                      setSelectedTestName(specificTest?.name ?? null);
                      setIsTestResultModalOpen(true);
                    }}
                  >
                    {text.slice(0, 4) === "View" ? (
                      <>
                        {text}
                      </>
                    ) : (text && (
                      <div className="text-black/70 dark:text-white/70">
                        {Math.min(parseFloat(specificTestRun?.status_info || "0") * 100, 99).toFixed(0)}% complete
                      </div>
                    )
                    )}
                  </button>
                </h1>
              </div>
            </div>
          </div>
        </Box>
        <Box>
          <div className="h-full flex items-center justify-center   ">
            <div className=" w-full flex justify-center gap-7">
              <Tooltip.Provider skipDelayDuration={100}>
                <Tooltip.Root delayDuration={100}>
                  <Tooltip.Trigger asChild>
                    <button className="outline-none border-none bg-transparent">
                      <Cog6ToothIcon
                        className="h-9 w-9 text-black hover:text-[#388aeb] dark:hover:text-[#388aeb] dark:text-white"
                        onClick={() => {
                          setSelectedTestId(specificTest?.id);
                          setSelectedTestName(specificTest?.name);
                          setIsEditTestModalOpen(true);
                        }}
                      />
                    </button>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black">
                      Modify Test
                      <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Tooltip.Provider>

              {!isRunning ? (
                <Tooltip.Provider skipDelayDuration={100}>
                  <Tooltip.Root delayDuration={100}>
                    <Tooltip.Trigger asChild>
                      <button
                        className="outline-none border-none bg-transparent"
                        onClick={onRunStopButtonPress}
                      >
                        <PlayCircleIcon className="h-9 w-9 text-black hover:text-[#388aeb] dark:hover:text-[#388aeb] dark:text-white" />
                      </button>
                    </Tooltip.Trigger>
                    <Tooltip.Portal>
                      <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black">
                        Run Test
                        <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                      </Tooltip.Content>
                    </Tooltip.Portal>
                  </Tooltip.Root>
                </Tooltip.Provider>
              ) : (
                <Tooltip.Provider skipDelayDuration={100}>
                  <Tooltip.Root delayDuration={100}>
                    <Tooltip.Trigger asChild>
                      <button
                        className="outline-none border-none bg-transparent"
                        onClick={onRunStopButtonPress}
                      >
                        <StopCircleIcon className="h-9 w-9 text-black hover:text-[#388aeb] dark:hover:text-[#388aeb] dark:text-white" />
                      </button>
                    </Tooltip.Trigger>
                    <Tooltip.Portal>
                      <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black">
                        Stop Running
                        <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                      </Tooltip.Content>
                    </Tooltip.Portal>
                  </Tooltip.Root>
                </Tooltip.Provider>
              )}
            </div>
          </div>
        </Box>
      </Grid>
    </div>
  );
};

export default TestItem;
