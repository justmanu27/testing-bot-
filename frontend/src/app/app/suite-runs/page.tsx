"use client";

import React, { useContext, useEffect, useState } from "react";
import { EnvironmentType, GlobalStateType, SuiteType } from "../../../utils/typesInterface";
import { GlobalStateContext } from "../../../globalState";
import {
  ChevronLeft,
  ChevronRight,
  CalendarClock,
} from "lucide-react";
import useSuiteRuns from "../../../hooks/useSuiteRuns";
import "react-loading-skeleton/dist/skeleton.css";
import useBots from "../../../hooks/useBots";
import useSuites from "../../../hooks/useSuites";
import useEnvironment from "../../../hooks/useEnvironment";
import useTests from "../../../hooks/useTests";
import CustomButton from "../../../elements/button";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import SubResultItem from "../../components/subResultItem";
import SchedulerModal from "../../components/modals/schedulerModal";
import SelectBotSuiteEnv from "../../components/selectBotSuiteEnv";
import { useSearchParams, useRouter } from "next/navigation";
import { cronScheduleToReadable } from "../../../utils/common";
import RunSuiteButton from "../../components/runSuiteButton";
import ModalsHandler from "../../components/modalsHandler";

const SuiteRunDashboard = () => {
  const maxPagesToShow = 5;

  // ######################## Data pulled from hooks/state ########################
  // Hardcoded value after multi-tenancy removal
  const organization = null;
  const {
    fetchSuiteRuns,
    totalPages,
    suiteRunData,
    isLoading: suiteRunsLoading,
    fetchSuiteRunSchedule,
    isScheduleLoading,
  } = useSuiteRuns();

  const {
    selectedBot,
    setSelectedBot,
    selectedSuite,
    setSelectedSuite,
    selectedEnvironment,
    setSelectedEnvironment,
    botLists,
    suiteLists,
    environmentLists,
    userId,
    organizationId,
    suiteRunSchedule,
    isApiLoading,
    testData,
    setSelectedSuiteRunId,
    setSelectedTestId,
    setSelectedVariantId,
    setSelectedBaselineId,
    setSelectedTestRunId,
    setSelectedVariantRunId,
    setSelectedEvaluationId,
    setSuiteLists,
    setEnvironmentLists,
  } = useContext(GlobalStateContext) as GlobalStateType;

  // ######################## UseState data ########################
  const [currentPage, setCurrentPage] = useState(1);
  const [isRunningSuiteRuns, setIsRunningSuiteRuns] = useState<boolean>(false);
  const [isSuiteRunResultModal, setIsSuiteRunResultModal] = useState<boolean>(false);

  // Modal states
  const [isSchedulerModal, setIsSchedulerModal] = useState<boolean>(false);
  const [isBotsModalOpen, setIsBotsModalOpen] = useState<boolean>(false);
  const [isSuiteModalOpen, setIsSuiteModalOpen] = useState<boolean>(false);
  const [isEnvironmentModalOpen, setIsEnvironmentModalOpen] = useState<boolean>(false);
  const [isTestResultModalOpen, setIsTestResultModalOpen] = useState<boolean>(false);
  const [isEditTestModalOpen, setIsEditTestModalOpen] = useState<boolean>(false);
  const [isEditBaselineModalOpen, setIsEditBaselineModalOpen] = useState<boolean>(false);
  const [isEditVariantModalOpen, setIsEditVariantModalOpen] = useState<boolean>(false);
  const [isEditSuiteSettingsModalOpen, setIsEditSuiteSettingsModalOpen] = useState<boolean>(false);
  // ######################## UseEffect functions ########################

  // Fetch bots when the user or organization changes
  useEffect(() => {
    if (!userId) return;

    fetchBots();
  }, [userId, organizationId]);

  // Fetch suites/environments when the bot changes
  useEffect(() => {
    if (!selectedBot) {
      setSelectedSuite(null);
      setSelectedEnvironment(null);
      setSuiteLists([]);
      setEnvironmentLists([]);
      return;
    };
    setSuiteLists([]);
    setEnvironmentLists([]);
    setSelectedSuite(null);
    setSelectedEnvironment(null);

    fetchSuites(selectedBot?.id);
    fetchEnvironment(selectedBot?.id);
  }, [selectedBot]);

  // Fetch suite runs/schedule/tests when the suite/environment changes
  useEffect(() => {
    if (!selectedSuite || !selectedEnvironment) return;
    if (isSuitesLoading || isEnvironmentsLoading || suiteRunsLoading) return;
    if (!selectedSuite?.id || !selectedEnvironment?.id) return;

    fetchSuiteRuns(selectedSuite?.id, selectedEnvironment?.id, currentPage, 10, true);
    fetchSuiteRunSchedule(selectedSuite?.id, selectedEnvironment?.id);
    fetchTests(selectedSuite?.id, selectedEnvironment?.id);
  }, [selectedSuite, selectedEnvironment, currentPage]);

  // Set the running suite runs state
  useEffect(() => {
    if (suiteRunData.filter((suite_run) => suite_run.status === "Running" || suite_run.status === "Evaluating").length > 0) setIsRunningSuiteRuns(true);
    else setIsRunningSuiteRuns(false);
  }, [suiteRunData]);

  // refresh data when the suite run result modal is closed
  useEffect(() => {
    if (!isSuiteRunResultModal) {
      refreshSuiteRunData();
    }
  }, [isSuiteRunResultModal]);

  // Refresh suite run status data every 5 seconds if any Suite Runs running, and 30 seconds if no test is running
  // Won't refresh if tab is not focused or modal is open
  useEffect(() => {
    if (!suiteRunData || !selectedSuite?.id || !selectedEnvironment?.id) return;

    const checkAndUpdateInterval = () => {
      const intervalTime = isRunningSuiteRuns ? 5000 : 30000;

      return setInterval(() => {
        if (document.visibilityState === "visible" && !isTestResultModalOpen && !isSuiteRunResultModal) {
          fetchSuiteRuns(selectedSuite?.id, selectedEnvironment?.id, currentPage, 10, false);
        }
      }, intervalTime);
    };

    let interval = checkAndUpdateInterval();
    const intervalChecker = setInterval(() => {
      clearInterval(interval);
      interval = checkAndUpdateInterval();
    }, 30000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && !isTestResultModalOpen && !isSuiteRunResultModal) {
        fetchSuiteRuns(selectedSuite?.id, selectedEnvironment?.id, currentPage, 10, false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      clearInterval(intervalChecker);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [suiteRunData, isRunningSuiteRuns, isTestResultModalOpen, isSuiteRunResultModal]);

  // ######################## Helper functions ########################

  const refreshSuiteRunData = (loader: boolean = false) => {
    if (!suiteRunData || !selectedSuite?.id || !selectedEnvironment?.id) return;
    // Refresh the suite run data after a 0.5 second delay
    fetchSuiteRuns(selectedSuite?.id, selectedEnvironment?.id, currentPage, 10, loader);
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const getVisiblePages = () => {
    let startPage = Math.max(currentPage - Math.floor(maxPagesToShow / 2), 1);
    let endPage = startPage + maxPagesToShow - 1;

    if (endPage > totalPages) {
      endPage = totalPages;
      startPage = Math.max(endPage - maxPagesToShow + 1, 1);
    }
    return Array.from(
      { length: endPage - startPage + 1 },
      (_, index) => startPage + index
    );
  };

  // ######################## SEARCH PARAM HANDLING ########################

  const router = useRouter();
  const searchParams = useSearchParams();
  const searchParamBotId = searchParams?.get("bot_id");
  const searchParamSuiteId = searchParams?.get("suite_id");
  const searchParamEnvId = searchParams?.get("environment_id");

  const searchParamSuiteRunId = searchParams?.get("suite_run_id");
  const searchParamModifySchedule = searchParams?.get("modify_schedule");

  const searchParamTestId = searchParams?.get("test_id");
  const searchParamVariantId = searchParams?.get("variant_id");
  const searchParamBaselineId = searchParams?.get("baseline_id");
  const searchParamTestRunId = searchParams?.get("test_run_id");
  const searchParamVariantRunId = searchParams?.get("variant_run_id");
  const searchParamEvaluationId = searchParams?.get("evaluation_id");

  const searchParamEditSuites = searchParams?.get("edit_suites");
  const searchParamEditVariants = searchParams?.get("edit_variants");
  const searchParamEditBaseline = searchParams?.get("edit_baseline");
  const searchParamEditTest = searchParams?.get("edit_test");
  const searchParamViewTestRun = searchParams?.get("view_test_run");

  const { fetchBots } = useBots(setSelectedBot, searchParamBotId);
  const { fetchSuites, isSuitesLoading } = useSuites(setSelectedSuite, searchParamSuiteId);
  const { fetchEnvironment, isEnvironmentsLoading } = useEnvironment(setSelectedEnvironment, searchParamEnvId);
  const { fetchTests } = useTests();

  // Handle the search params
  useEffect(() => {
    if (!userId) return;

    if (searchParamSuiteRunId) {
      setSelectedSuiteRunId(searchParamSuiteRunId);
      setIsSuiteRunResultModal(true);
    }

    if (searchParamModifySchedule) { setIsSchedulerModal(true); }

    if (searchParamTestId) { setSelectedTestId(searchParamTestId); }
    if (searchParamTestRunId) { setSelectedTestRunId(searchParamTestRunId); }
    if (searchParamVariantId) { setSelectedVariantId(searchParamVariantId); }
    if (searchParamVariantRunId) { setSelectedVariantRunId(searchParamVariantRunId); }
    if (searchParamEvaluationId) { setSelectedEvaluationId(searchParamEvaluationId); }
    if (searchParamBaselineId) { setSelectedBaselineId(searchParamBaselineId); }

    if (searchParamEditSuites) { setIsSuiteModalOpen(true); }
    if (searchParamEditVariants) { setIsEditVariantModalOpen(true); }
    if (searchParamEditBaseline) { setIsEditBaselineModalOpen(true); }
    if (searchParamEditTest) { setIsEditTestModalOpen(true); }
    if (searchParamViewTestRun) { setIsTestResultModalOpen(true); }

    // remove the search params
    router.push("/app/suite-runs");

  }, [searchParams, userId, organization]);

  // ########################################################################

  return (
    <div className="mainContainer gap-5 flex flex-col">
      <div className=" border-2 rounded-lg border-[#f0f0f0] dark:bg-[#212427] dark:border-[#434447] bg-white mt-4">
        <SelectBotSuiteEnv
          botLists={botLists}
          selectedBot={selectedBot}
          setSelectedBot={setSelectedBot}
          suiteLists={suiteLists}
          selectedSuite={selectedSuite}
          setSelectedSuite={setSelectedSuite}
          environmentLists={environmentLists}
          selectedEnvironment={selectedEnvironment}
          setSelectedEnvironment={setSelectedEnvironment}
          setIsBotsModalOpen={setIsBotsModalOpen}
          setIsSuiteModalOpen={setIsSuiteModalOpen}
          setIsEnvironmentModalOpen={setIsEnvironmentModalOpen}
        />
      </div>

      <div className="flex-1 overflow-auto bg-white dark:bg-[#212427] border-2 rounded-lg border-[#f0f0f0] dark:border-[#434447] mb-8" id="flex-container">
        <div className="text-md p-4 border-b border-[#f0f0f0] w-full flex flex-col items-center">
          {(selectedEnvironment as EnvironmentType)?.status == "Suspended" && (
            <div className="w-full border border-warning rounded-xl p-2 bg-warningLight mb-4 px-4 text-center font-light text-black/80 text-sm">
              Selected Environment is currently Suspended. You can resume it in the
              {" "}
              <a className="text-[#388AEB] hover:underline" href="/app/dashboard" target="_blank">Overview Dashboard</a>
              .
            </div>
          )}
          <div className="flex w-full items-center">
            <div className="">
              <CustomButton
                variant="outline"
                color="gray"
                className="dark:text-white whitespace-nowrap"
                svgIcon={<CalendarClock size={16} />}
                onClick={() => {
                  setIsSchedulerModal(true)
                }}
              >
                {suiteRunSchedule ? ("Modify Schedule") : ("Schedule Suite Run")}
              </CustomButton>
            </div>

            <div className="text-md mx-8 text-center">
              {isSuitesLoading || isEnvironmentsLoading || isScheduleLoading ? (
                <div>
                  <Skeleton width={300} height={40} />
                </div>
              ) : suiteRunSchedule && (
                <p className="">
                  {selectedSuite?.name} is scheduled to run on {selectedEnvironment?.name} {" "}
                  <span className="font-semibold text-[#388AEB]">
                    {cronScheduleToReadable(suiteRunSchedule.schedule, suiteRunSchedule?.timezone || "UTC")}.
                  </span>
                </p>
              )}
            </div>

            <div className="ml-auto">
              <RunSuiteButton
                selectedSuite={selectedSuite as SuiteType}
                selectedEnvironment={selectedEnvironment as EnvironmentType}
                refreshTestData={(callback) => {
                  refreshSuiteRunData(true);
                  callback();
                }}
                testData={testData}
                suiteRunData={suiteRunData}
              />
            </div>
          </div>
        </div>
        <div className="">
          {suiteRunData?.filter(suiteRun => suiteRun.status === "Running" || suiteRun.status === "Evaluating").length > 0 && (
            <div className="border-b border-[#f0f0f0] pb-8">
              <h2 className="text-lg font-semibold p-4">
                Currently Running
              </h2>
              <div className="px-4 space-y-2">
                {suiteRunData?.filter(suiteRun => suiteRun.status === "Running" || suiteRun.status === "Evaluating").map((suiteRun) => (
                  <SubResultItem
                    key={suiteRun.id}
                    title={suiteRun?.name || `${selectedSuite?.name} - ${selectedEnvironment?.name}`}
                    runData={suiteRun}
                    viewDetailsHandler={() => {
                      setSelectedSuiteRunId(suiteRun.id);
                      setIsSuiteRunResultModal(true);
                    }}
                    isSuiteRun={true}
                    onDeleteComplete={refreshSuiteRunData}
                  />
                ))}
              </div>
            </div>
          )}

          <h2 className="text-lg font-semibold p-4">
            Completed
          </h2>
          {(isSuitesLoading || isEnvironmentsLoading || suiteRunsLoading || isApiLoading) ? (
            <div className="px-4 space-y-2">
              <Skeleton count={8} height={60} />
            </div>
          ) : (
            <div className="px-4 space-y-2">
              {suiteRunData?.filter(suiteRun => suiteRun.status !== "Running" && suiteRun.status !== "Evaluating").map((suiteRun) => (
                <SubResultItem
                  key={suiteRun.id}
                  title={suiteRun?.name || `${selectedSuite?.name} - ${selectedEnvironment?.name}`}
                  runData={suiteRun}
                  viewDetailsHandler={() => {
                    setSelectedSuiteRunId(suiteRun.id);
                    setIsSuiteRunResultModal(true);
                  }}
                  isSuiteRun={true}
                  onDeleteComplete={refreshSuiteRunData}
                />
              ))}
              {suiteRunData?.length === 0 && (
                <div className="text-center text-sm pt-8">
                  No completed Suite Runs.
                </div>
              )}
            </div>
          )}

          <div className="w-full flex justify-end items-center">
            {suiteRunData?.length !== 0 && (
              <nav className="flex items-center justify-end px-3 h-[64px] w-[292px]">
                <div className=" ">
                  <button
                    onClick={handlePreviousPage}
                    disabled={currentPage === 1}
                    className="flex items-center border-transparent pr-1 disabled:text-[#bfbfbf] text-sm font-medium text-gray-500 hover:border-gray-300 hover:text-gray-700"
                  >
                    <ChevronLeft
                      className="h-5 w-5 text-gray-400"
                      aria-hidden="true"
                    />
                  </button>
                </div>
                <div className="hidden md:flex gap-2 mx-1.5">
                  {getVisiblePages().map((page) => (
                    <button
                      key={page}
                      onClick={() => setCurrentPage(page)}
                      className={`flex justify-center items-center border-2 px-4 w-[32px] h-[34px] rounded-md text-sm font-normal font-poppin ${currentPage === page
                        ? "text-[#388AEB] font-semibold border-1 border-[#388AEB]"
                        : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
                        }`}
                    >
                      {page}
                    </button>
                  ))}
                </div>
                <div className="">
                  <button
                    onClick={handleNextPage}
                    disabled={currentPage === totalPages}
                    className="flex items-center border-transparent pl-1 disabled:text-[#bfbfbf] text-sm font-medium text-gray-500 hover:border-gray-300 hover:text-gray-700"
                  >
                    <ChevronRight
                      className="h-5 w-5 text-gray-400"
                      aria-hidden="true"
                    />
                  </button>
                </div>
              </nav>
            )}
          </div>
        </div>
      </div>

      {isSchedulerModal && selectedSuite && selectedEnvironment && (
        <SchedulerModal
          isSchedulerModal={isSchedulerModal}
          setIsSchedulerModal={setIsSchedulerModal}
          suite={selectedSuite as SuiteType}
          environment={selectedEnvironment as EnvironmentType}
        />
      )}

      <ModalsHandler
        isBotsModalOpen={isBotsModalOpen}
        setIsBotsModalOpen={setIsBotsModalOpen}
        isSuiteModalOpen={isSuiteModalOpen}
        setIsSuiteModalOpen={setIsSuiteModalOpen}
        isEnvironmentModalOpen={isEnvironmentModalOpen}
        setIsEnvironmentModalOpen={setIsEnvironmentModalOpen}
        isTestResultModalOpen={isTestResultModalOpen}
        setIsTestResultModalOpen={setIsTestResultModalOpen}
        isEditTestModalOpen={isEditTestModalOpen}
        setIsEditTestModalOpen={setIsEditTestModalOpen}
        isEditBaselineModalOpen={isEditBaselineModalOpen}
        setIsEditBaselineModalOpen={setIsEditBaselineModalOpen}
        isEditVariantModalOpen={isEditVariantModalOpen}
        setIsEditVariantModalOpen={setIsEditVariantModalOpen}
        isSuiteRunResultModalOpen={isSuiteRunResultModal}
        setIsSuiteRunResultModalOpen={setIsSuiteRunResultModal}
        isEditSuiteSettingsModalOpen={isEditSuiteSettingsModalOpen}
        setIsEditSuiteSettingsModalOpen={setIsEditSuiteSettingsModalOpen}
      />
    </div>
  );
};

export default SuiteRunDashboard;
