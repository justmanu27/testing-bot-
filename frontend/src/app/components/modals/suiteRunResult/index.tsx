import { Dialog, Skeleton } from "@radix-ui/themes";
import CustomButton from "../../../../elements/button";
import { Trash, Check, X, CircleSlash, Shuffle, SquareActivity, ArrowUpNarrowWide } from "lucide-react";
import React, { useContext, useEffect, useState } from "react";
import "react-loading-skeleton/dist/skeleton.css";
import moment from "moment";
import UserHover from "../../userHover";
import DeleteModal from "../deleteModal";
import useSuiteRuns from "../../../../hooks/useSuiteRuns";
import useSuites from "../../../../hooks/useSuites";
import useEnvironment from "../../../../hooks/useEnvironment";
import { SuiteRunType, GlobalStateType, TestRunType } from "../../../../utils/typesInterface";
import { GlobalStateContext } from "../../../../globalState";
import SubResultItem from "../../subResultItem";
import LoadingSpin from "react-loading-spin";
import ElapsedTime from "../../elapsedTime";
import CopyButton from "../../copyButton";
import RebaselineAllModal from "./rebaselineAllModal";
import * as Tooltip from "@radix-ui/react-tooltip";

interface ModalProps {
  isSuiteRunResultModal: boolean;
  setIsSuiteRunResultModal: (isSuiteRunResultModal: boolean) => void;
  isTestResultModalOpen: boolean;
  setIsTestResultModalOpen: (isTestResultModalOpen: boolean) => void;
}

const SuiteRunResult: React.FC<ModalProps> = ({
  isSuiteRunResultModal,
  setIsSuiteRunResultModal,
  isTestResultModalOpen,
  setIsTestResultModalOpen,
}: ModalProps) => {
  const [isDeleteModal, setIsDeleteModal] = useState(false);
  const { deleteSuiteRun, fetchSuiteRun } = useSuiteRuns();
  const {
    selectedBot,
    selectedSuite,
    selectedEnvironment,
    setSelectedTestId,
    setSelectedTestRunId,
    selectedSuiteRunId,
    setSelectedSuiteRunId,
    setSelectedSuite,
    setSelectedEnvironment,
  } = useContext(GlobalStateContext) as GlobalStateType;

  const { fetchSpecificEnvironment } = useEnvironment(setSelectedEnvironment, selectedEnvironment?.id);
  const { fetchSuite: fetchSpecificSuite } = useSuites(setSelectedSuite, selectedSuite?.id);

  // Create dictonary test_id: test_name from testData
  const [filters, setFilters] = useState({ tab: "View all" });
  const [filteredData, setFilteredData] = useState<TestRunType[] | undefined | null>(null);
  const [existingFilterOptions, setExistingFilterOptions] = useState<any[]>([]);
  const [isRebaselineModal, setIsRebaselineModal] = useState(false);

  const [specificSuiteRun, setSpecificSuiteRun] = useState<SuiteRunType | undefined>(undefined);
  const [hasOpened, setHasOpened] = useState(false);

  useEffect(() => {
    if (!selectedSuiteRunId) return;

    fetchSuiteRun(selectedSuiteRunId).then((suite_run_data) => {
      setSpecificSuiteRun(suite_run_data);
      setHasOpened(true);

      // if no selected suite or selected environment, then set it
      if (!selectedSuite) {
        fetchSpecificSuite(suite_run_data?.suite_id).then((data) => {
          setSelectedSuite(data);
        });
      }
      if (!selectedEnvironment) {
        fetchSpecificEnvironment(suite_run_data?.environment_id).then((data) => {
          setSelectedEnvironment(data);
        });
      }
    });


  }, [isSuiteRunResultModal])

  useEffect(() => {
    if (!selectedSuiteRunId) return;
    if (!hasOpened) return;
    if (isTestResultModalOpen) return;

    fetchSuiteRun(selectedSuiteRunId).then((data) => {
      setSpecificSuiteRun(data);
    });
  }, [isTestResultModalOpen])

  const filterData = (status: string) => {
    let filteredItems: TestRunType[] = [];
    if (status === "View all") {
      filteredItems = specificSuiteRun?.test_runs || [];
    } else {
      filteredItems = specificSuiteRun?.test_runs?.filter((item: TestRunType) => {
        return item.status === status;
      }) || [];
    }

    // Sort alphabetically by status_info
    filteredItems.sort((a: TestRunType, b: TestRunType) => {
      return (b.status_info || "").localeCompare(a.status_info || "");
    });

    return filteredItems;
  };

  const handleFilterButtonClick = (status: string) => {
    setFilters({
      ...filters,
      tab: status,
    });
    setFilteredData(filterData(status));
  };

  useEffect(() => {
    let filterOptions = [{
      key: 1,
      label: "View all",
      status: "View all",
      include: false,
    }]

    specificSuiteRun?.test_runs?.forEach((item: TestRunType) => {
      if (!filterOptions.find((option) => option.status === item.status)) {
        if (!item.status) return;
        filterOptions.push({
          key: filterOptions.length + 1,
          label: item.status,
          status: item.status,
          include: true,
        });
      }
    });
    setExistingFilterOptions(filterOptions);

    setFilteredData(filterData(filters.tab));
  }, [specificSuiteRun?.test_runs]);

  // Refresh test run data every 5 seconds if it is currently running
  useEffect(() => {
    if (!specificSuiteRun) return;

    const checkAndUpdateInterval = () => {
      const intervalTime = 5000;

      return setInterval(() => {
        if (document.visibilityState === "visible" && (specificSuiteRun?.status === "Running" || specificSuiteRun?.status === "Evaluating")) {
          fetchSuiteRun(specificSuiteRun?.id).then((data) => {
            setSpecificSuiteRun(data);
          });
        }
      }, intervalTime);
    };

    let interval = checkAndUpdateInterval();

    const intervalChecker = setInterval(() => {
      clearInterval(interval);
      interval = checkAndUpdateInterval();
    }, 30000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && (specificSuiteRun?.status === "Running" || specificSuiteRun?.status === "Evaluating")) {
        fetchSuiteRun(specificSuiteRun?.id).then((data) => {
          setSpecificSuiteRun(data);
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      clearInterval(intervalChecker);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [specificSuiteRun]);

  return (
    <>
      <Dialog.Root open={isSuiteRunResultModal} onOpenChange={setIsSuiteRunResultModal}>
        <Dialog.Content
          style={{
            maxWidth: "95vw",
            maxHeight: "95vh",
          }}
          className="overflow-hidden"
          aria-describedby={undefined}
        >
          <div className="h-full relative">
            <div className="flex flex-col h-[90vh]">
              <Dialog.Title className="border-b border-[#e9e5e5] dark:border-[#4a4c4f] flex items-center">
                <div className="ml-8 flex w-full items-center">
                  <CopyButton name={"Suite Run URL"} url={`${window.location.href}?bot_id=${selectedBot?.id}&suite_id=${selectedSuite?.id}&environment_id=${selectedEnvironment?.id}&suite_run_id=${specificSuiteRun?.id}`} />
                  <div className="text-black font-light dark:text-white mr-1 text-base">
                    Suite Run:
                  </div>
                  <div className="flex items-center">
                    <p className="p-1 text-black dark:text-white text-base font-normal font-semibold">
                      {specificSuiteRun?.name || `${selectedSuite?.name} - ${selectedEnvironment?.name}`}
                    </p>
                  </div>
                  <div className="flex ml-auto mr-4 flex-col py-4">
                    <div className="text-black dark:text-white font-light text-sm">
                      Executed by {<UserHover user_id={specificSuiteRun?.created_by || ""} border={false} />} on{" "}
                      <span className="font-medium">
                        {moment.utc(specificSuiteRun?.created_at).local().format("MMM DD, Y [at] h:mm A")}
                      </span>
                    </div>
                    {selectedBot?.name && selectedSuite?.name && selectedEnvironment?.name && (
                      <p className="text-black/80 dark:text-white/80 font-light text-xs ml-auto mt-2">
                        {selectedBot.name} - {selectedSuite.name} - {selectedEnvironment.name}
                      </p>
                    )}
                  </div>
                </div>
              </Dialog.Title>
              <div className="flex flex-col px-5 py-5 overflow-y-auto">
                {specificSuiteRun ? (
                  <div>
                    {specificSuiteRun.status == "Fail" && (
                      <div className="bg-dangerLight px-6 py-5 rounded-lg flex items-start gap-4">
                        <div className="mt-0.5">
                          <div className="bg-[#E1654A] p-1 rounded-2xl flex items-center justify-center ">
                            <X color="#ffffff" size={14} />
                          </div>
                        </div>
                        <div className="flex flex-col w-full">
                          <h1 className="text-black text-base font-normal">{specificSuiteRun?.status}</h1>
                          <p className="text-black text-sm font-normal">{specificSuiteRun?.status_info}</p>
                          <GeneratedReportAndConcurrency suiteRun={specificSuiteRun} />
                        </div>
                      </div>
                    )}
                    {specificSuiteRun.status == "Pass" && (
                      <div className="bg-successLight px-6 py-5 rounded-lg flex items-start gap-4">
                        <div className="mt-0.5">
                          <div className="bg-[#54CA6E] p-1 rounded-2xl flex items-center justify-center ">
                            <Check color="#ffffff" size={14} />
                          </div>
                        </div>
                        <div className="flex flex-col w-full">
                          <h1 className="text-black text-base font-normal">{specificSuiteRun?.status}</h1>
                          <p className="text-black text-sm font-normal">All Test Runs in the Suite Run passed.</p>
                          <GeneratedReportAndConcurrency suiteRun={specificSuiteRun} />
                        </div>
                      </div>
                    )}
                    {specificSuiteRun.status == "Mixed" && (
                      <div className=" bg-warningLight px-6 py-5 rounded-lg flex items-start gap-4">
                        <div className="mt-0.5">
                          <div className="bg-warning p-1 rounded-2xl flex items-center justify-center ">
                            <Shuffle color="#ffffff" size={14} />
                          </div>
                        </div>
                        <div className="flex flex-col w-full">
                          <h1 className="text-black text-base font-normal">{specificSuiteRun?.status}</h1>
                          <p className="text-black text-sm font-normal">{specificSuiteRun?.status_info}</p>
                          <GeneratedReportAndConcurrency suiteRun={specificSuiteRun} />
                        </div>
                      </div>
                    )}
                    {specificSuiteRun.status == "Stopped" && (
                      <div className=" bg-[#f0f0f0] px-6 py-5 rounded-lg flex items-start gap-4">
                        <div className="mt-0.5">
                          <div className="bg-black p-1 rounded-2xl flex items-center justify-center ">
                            <CircleSlash color="#ffffff" size={14} />
                          </div>
                        </div>
                        <div className="flex flex-col w-full">
                          <h1 className="text-black text-base font-normal">{specificSuiteRun?.status}</h1>
                          <div className="text-black text-sm font-normal">This Test Run was stopped by {<UserHover user_id={specificSuiteRun.last_updated_by} />} on {moment.utc(specificSuiteRun.last_updated_at).local().format("MMM DD, Y [at] h:mm A")}.</div>
                          <GeneratedReportAndConcurrency suiteRun={specificSuiteRun} />
                        </div>
                      </div>
                    )}
                    {specificSuiteRun.status == "Error" && (
                      <div className="bg-dangerLight px-6 py-5 rounded-lg flex items-start gap-4">
                        <div className="mt-0.5">
                          <div className="bg-[#E1654A] p-1 rounded-2xl flex items-center justify-center ">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                              <rect width="24" height="24" rx="12" fill="#E1654A" />
                              <path
                                d="M12.975 6.185L12.754 14.43H11.139L10.918 6.185H12.975ZM12.006 18.119C11.6547 18.119 11.36 18 11.122 17.762C10.884 17.524 10.765 17.2293 10.765 16.878C10.765 16.5267 10.884 16.232 11.122 15.994C11.36 15.756 11.6547 15.637 12.006 15.637C12.346 15.637 12.635 15.756 12.873 15.994C13.111 16.232 13.23 16.5267 13.23 16.878C13.23 17.2293 13.111 17.524 12.873 17.762C12.635 18 12.346 18.119 12.006 18.119Z"
                                fill="white"
                              />
                            </svg>
                          </div>
                        </div>
                        <div className="flex flex-col w-full">
                          <h1 className="text-black text-base font-normal">{specificSuiteRun?.status}</h1>
                          <p className="text-black text-sm font-normal">{specificSuiteRun?.status_info}</p>
                          <GeneratedReportAndConcurrency suiteRun={specificSuiteRun} />
                        </div>
                      </div>
                    )}
                    {specificSuiteRun.status == "Running" && (
                      <div className="bg-primary px-6 py-5 rounded-lg flex items-start gap-4">
                        <div className="mt-0.5">
                          <div className="p-1 rounded-2xl flex items-center justify-center">
                            <LoadingSpin
                              size="27px"
                              primaryColor="#388aeb"
                              secondaryColor="transparent"
                              width={"3px"}
                            />
                          </div>
                        </div>
                        <div className="flex flex-col w-full">
                          <h1 className="text-black text-base font-normal">
                            {"Suite Run in progress — currently "}
                            <span className="text-[#388AEB] font-bold">
                              {Math.min(parseFloat(specificSuiteRun?.status_info || "0") * 100, 99).toFixed(0)}%
                            </span>
                            {" complete ("}
                            {specificSuiteRun?.completed_evaluations}
                            {" out of "}
                            {specificSuiteRun?.total_evaluations}
                            {" Evaluations)"}
                          </h1>
                          <div className="text-black text-sm font-normal pt-2">
                            {"The Suite Run was started "}
                            {moment.utc(specificSuiteRun?.created_at).local().fromNow()}
                            {specificSuiteRun?.initiation_type === "Manual" && (
                              <span className=""> {" by "} <UserHover user_id={specificSuiteRun?.created_by} border={false} /></span>
                            )}
                            {specificSuiteRun?.initiation_type === "Scheduled" && (
                              <span className=""> {" as a scheduled run "} </span>
                            )}
                            {", and is executing "}
                            {specificSuiteRun?.execution_environment === "cloud" ? (
                              <>
                                {"with the Puppeteer Worker"}
                              </>
                            ) : (
                              <>
                                in <UserHover user_id={specificSuiteRun?.created_by} border={false} />&apos;s browser
                              </>
                            )}
                            {"."}
                          </div>
                          <GeneratedReportAndConcurrency suiteRun={specificSuiteRun} />
                        </div>
                      </div>
                    )}
                    {specificSuiteRun.status == "Evaluating" && (
                      <div className="bg-primary px-6 py-5 rounded-lg flex items-start gap-4">
                        <div className="mt-0.5">
                          <div className="p-1 rounded-2xl flex items-center justify-center">
                            <LoadingSpin
                              size="27px"
                              primaryColor="#388aeb"
                              secondaryColor="transparent"
                              width={"3px"}
                            />
                          </div>
                        </div>
                        <div className="flex flex-col w-full">
                          <h1 className="text-black text-base font-normal">
                            {"Suite Run in progress — currently "}
                            <span className="text-[#388AEB] font-bold">
                              {Math.min(parseFloat(specificSuiteRun?.status_info || "0") * 100, 99).toFixed(0)}%
                            </span>
                            {" complete"}
                          </h1>
                        </div>
                      </div>
                    )}
                    {!["Pass", "Running", "Evaluating"].includes(specificSuiteRun?.status || "") && (
                      <CustomButton
                        variant="outline"
                        color="gray"
                        className="w-full mt-4 text-sm"
                        svgIcon={<SquareActivity size={16} />}
                        onClick={() => {
                          setIsRebaselineModal(true);
                        }}
                      >
                        Rebaseline Suite with Suite Run results
                      </CustomButton>
                    )}
                    {specificSuiteRun?.average_replayed_elapsed_seconds ? (
                      <div className="mt-4">
                        <ElapsedTime time={specificSuiteRun?.average_replayed_elapsed_seconds || 0} />
                      </div>
                    ) : (
                      null
                    )}
                  </div>
                ) : (
                  <div className="flex w-full p-2">
                    <Skeleton className="w-full h-36" />
                  </div>
                )}
                {specificSuiteRun ? (
                  <div className="p-2 rounded-lg my-4 bg-[#fdfcfa] dark:bg-black border border-[#f0f0f0] dark:border-[#434447]">
                    {existingFilterOptions && existingFilterOptions.length > 2 && (
                      <div className="flex mb-2 w-full bg-white dark:bg-black text-sm border-[#d9d9d9] border dark:border-[#434447] rounded-lg">
                        {existingFilterOptions?.map((item, i) => (
                          <button
                            key={i}
                            className={`w-full px-3.5 py-1.5 text-black dark:text-white font-light font-poppin border-r border-[#f0f0f0] dark:border-[#434447] ${i === 0 ? "rounded-l-lg" : ""
                              } ${i === existingFilterOptions.length - 1
                                ? "border-r-0"
                                : ""
                              } ${filters.tab === item.status
                                ? "bg-[#f5f5f5] text-black dark:bg-[#434447] dark:text-white "
                                : ""
                              }`}
                            onClick={() => {
                              handleFilterButtonClick(item.status);
                            }}
                          >
                            {item.label}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex flex-col gap-2 bg-white dark:bg-black">
                      {filteredData && [...filteredData]
                        .sort((a: TestRunType, b: TestRunType) => {
                          // Put items without completed_at at the top
                          if (!a.completed_at && !b.completed_at) return 0;
                          if (!a.completed_at) return -1;
                          if (!b.completed_at) return 1;

                          // Sort by completed_at in descending order (most recent first)
                          return new Date(b.completed_at).getTime() - new Date(a.completed_at).getTime();
                        })
                        .map((testRun: TestRunType) => (
                          <SubResultItem
                            key={testRun.id}
                            title={testRun.test_name || "Untitled Test"}
                            runData={testRun}
                            viewDetailsHandler={() => {
                              setSelectedTestId(testRun.test_id);
                              setSelectedTestRunId(testRun.id);
                              setIsTestResultModalOpen(true);
                            }}
                            isSuiteRun={false}
                          />
                        ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2 w-full p-2">
                    <Skeleton className="w-full h-10" />
                    <Skeleton className="w-full h-10" />
                    <Skeleton className="w-full h-10" />
                  </div>
                )}
                <div className="py-2">
                  <CustomButton
                    variant="outline"
                    color="red"
                    svgIcon={<Trash size={17} />}
                    isDanger
                    onClick={() => {
                      setIsDeleteModal(true);
                    }}
                  >
                    {`Delete Suite Run (${moment.utc(specificSuiteRun?.created_at).local().format("MMM DD, Y [at] h:mm A")})`}
                  </CustomButton>
                </div>
              </div>
              <div className="bg-white dark:bg-black border-t px-3 py-0.5 border-[#e9e5e5] dark:border-t dark:border-[#434447] w-full mt-auto">
                <div className="flex justify-end py-2">
                  <Dialog.Close>
                    <CustomButton
                      variant="outline"
                      color="gray"
                      className="dark:text-white"
                      aria-label="Close dialog"
                    >
                      Done
                    </CustomButton>
                  </Dialog.Close>
                </div>
              </div>
            </div>
          </div>
        </Dialog.Content >

        {isDeleteModal && (
          <DeleteModal
            onClick={() => {
              if (specificSuiteRun) {
                deleteSuiteRun(specificSuiteRun.id);
                setIsDeleteModal(false);
                setSelectedSuiteRunId(null);
                setIsSuiteRunResultModal(false);
              }
            }}
            description={`Are you sure you want to delete this Suite Run? This will delete all of the Suite Run's corresponding Test Run data. This action cannot be undone.`}
            isDeleteModal={isDeleteModal}
            setIsDeleteModal={setIsDeleteModal}
            title={`Delete Suite Run`}
          />
        )}

        {isRebaselineModal && selectedSuiteRunId && (
          <RebaselineAllModal
            isRebaselineModal={isRebaselineModal}
            setIsRebaselineModal={setIsRebaselineModal}
            suiteRunId={selectedSuiteRunId}
            onRebaselineSuccess={() => {
              fetchSuiteRun(selectedSuiteRunId).then((data) => {
                setSpecificSuiteRun(data);
              });
            }}
          />
        )}

      </Dialog.Root >
    </>
  );
};

const GeneratedReportAndConcurrency = ({ suiteRun }: { suiteRun: SuiteRunType }) => {
  return (
    <div className="flex flex-row w-full text-sm items-center mt-6">
      {suiteRun?.status !== "Running" && suiteRun?.status !== "Evaluating" && (
        <button
          className="underline text-black/80 hover:text-black duration-200 w-min whitespace-nowrap"
          onClick={() => {
            window.open(`/interactive-report?suite_run_id=${suiteRun.id}`, "_blank");
          }}
        >
          View generated report for this Suite Run.
        </button>
      )}
      <div className="ml-auto">
        <Tooltip.Provider skipDelayDuration={100}>
          <Tooltip.Root delayDuration={100}>
            <Tooltip.Trigger>
              <div className="flex items-center gap-1 text-sm text-black/80 cursor-default">
                <ArrowUpNarrowWide size={14} />
                {suiteRun.status === "Running" ? (
                  <div>
                    {Math.min(suiteRun.concurrency_count ?? 0, suiteRun.concurrency_limit ?? 0)} / {suiteRun.concurrency_limit}
                  </div>
                ) : (
                  <div>
                    {suiteRun.concurrency_limit}
                  </div>
                )}
              </div>
            </Tooltip.Trigger>
            <Tooltip.Portal>
              <Tooltip.Content sideOffset={5} className="TooltipContent text-sm bg-black px-3 py-2 ">
                {suiteRun.status === "Running" ? (
                  <div>
                    {"Executing at concurrency: "}
                    {suiteRun.concurrency_count} / {suiteRun.concurrency_limit}
                  </div>
                ) : (
                  <div>
                    {"Executed at concurrency: "}
                    {suiteRun.concurrency_limit}
                  </div>
                )}
                <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
              </Tooltip.Content>
            </Tooltip.Portal>
          </Tooltip.Root>
        </Tooltip.Provider>
      </div>
    </div>
  );
};

export default SuiteRunResult;