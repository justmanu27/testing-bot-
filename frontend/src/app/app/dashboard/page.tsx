"use client";

import React, { useContext, useEffect, useState } from "react";
import {
  GlobalStateType,
  OverviewAll,
  OverviewAllBot,
  OverviewAllSuite,
  OverviewCurrentlyRunning,
  OverviewCurrentlyRunningSub,
  OverviewScheduledSuiteRuns,
  OverviewSuspend,
  OverviewSuspendEnvironment,
} from "../../../utils/typesInterface";
import { GlobalStateContext } from "../../../globalState";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import useOverview from "../../../hooks/useOverview";
import StatusBar from "../../components/statusBar";
import { ViewDetailsButton } from "../../components/subResultItem";
import * as Tooltip from "@radix-ui/react-tooltip";
import * as Accordion from "@radix-ui/react-accordion";
import {
  StopCircle,
  History,
  CalendarClock,
  IterationCcw,
  Settings,
  ChevronDown,
  CircleMinus,
  CircleFadingArrowUp,
  AppWindow,
  Layers,
  CircleUser,
  ShieldCheck,
  MessageCircleQuestion,
  Repeat1,
  Languages,
  ListChecks,
  ExternalLink,
  RefreshCw,
} from "lucide-react";
import CustomButton from "../../../elements/button";
import UserHover from "../../components/userHover";
import moment from "moment";
import { cronScheduleToReadable } from "../../../utils/common";
import useUpdateEnvironment from "../../../hooks/useUpdateEnvironment";
import useUpdateBot from "../../../hooks/useUpdateBot";
import useSuiteRuns from "../../../hooks/useSuiteRuns";
import ModalsHandler from "../../components/modalsHandler";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "react-toastify";


const OverviewDashboard = () => {
  const {
    userId,
    organizationId,
    setSelectedTestId,
    setSelectedTestRunId,
    setSelectedVariantId,
    setSelectedVariantRunId,
    setSelectedEvaluationId,
    setSelectedBaselineId,
    setSelectedSuiteRunId,
  } = useContext(GlobalStateContext) as GlobalStateType;

  const {
    overviewCurrentlyRunningData,
    fetchOverviewCurrentlyRunning,
    setOverviewCurrentlyRunningData,
    overviewScheduledSuiteRunsData,
    fetchOverviewScheduledSuiteRuns,
    overviewSuspendData,
    setOverviewSuspendData,
    fetchOverviewSuspend,
    overviewAllData,
    fetchOverviewAll,
    isOverviewCurrentlyRunningLoading,
    isOverviewScheduledSuiteRunsLoading,
    isOverviewSuspendLoading,
    isOverviewAllLoading,
  } = useOverview();

  const { suspendEnvironment, resumeEnvironment } = useUpdateEnvironment();
  const { suspendBot, resumeBot } = useUpdateBot();
  const { stopAllRuns, stopSuiteRun, executeSuiteRun } = useSuiteRuns();

  const [isBotsModalOpen, setIsBotsModalOpen] = useState<boolean>(false);
  const [isSuiteModalOpen, setIsSuiteModalOpen] = useState<boolean>(false);
  const [isEnvironmentModalOpen, setIsEnvironmentModalOpen] = useState<boolean>(false);
  const [isTestResultModalOpen, setIsTestResultModalOpen] = useState<boolean>(false);
  const [isEditTestModalOpen, setIsEditTestModalOpen] = useState<boolean>(false);
  const [isEditBaselineModalOpen, setIsEditBaselineModalOpen] = useState<boolean>(false);
  const [isEditVariantModalOpen, setIsEditVariantModalOpen] = useState<boolean>(false);
  const [isSuiteRunResultModal, setIsSuiteRunResultModal] = useState<boolean>(false);
  const [isEditSuiteSettingsModalOpen, setIsEditSuiteSettingsModalOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!userId) return;

    fetchOverviewCurrentlyRunning();
    fetchOverviewScheduledSuiteRuns();
    fetchOverviewSuspend();
    fetchOverviewAll();
  }, [userId, organizationId]);

  // Refresh suite run status data every 10 seconds if any Suite Runs running, and every minute if no test is running
  // Won't refresh if tab is not focused or modal is open
  useEffect(() => {
    if (!overviewCurrentlyRunningData) return;

    const checkAndUpdateInterval = () => {
      const intervalTime = overviewCurrentlyRunningData.items.length > 0 ? 10_000 : 60_000;

      return setInterval(() => {
        if (document.visibilityState === "visible") {
          fetchOverviewCurrentlyRunning(false);
        }
      }, intervalTime);
    };

    let interval = checkAndUpdateInterval();
    const intervalChecker = setInterval(() => {
      clearInterval(interval);
      interval = checkAndUpdateInterval();
    }, 30000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        fetchOverviewCurrentlyRunning(false);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      clearInterval(intervalChecker);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [overviewCurrentlyRunningData, isOverviewCurrentlyRunningLoading]);

  const handleSuspendResumeEnvironment = (environmentId: string, action: "suspend" | "resume") => {
    if (action === "suspend") {
      suspendEnvironment(environmentId);
    } else {
      resumeEnvironment(environmentId);
    }

    // update the overviewSuspendData instantly
    let oldOverviewSuspendData = overviewSuspendData;
    oldOverviewSuspendData?.bots.forEach((bot) => {
      bot.environments.forEach((environment) => {
        if (environment.id === environmentId) {
          environment.status = action === "suspend" ? "Suspended" : "Active";
        }
      })
    })
    setOverviewSuspendData(oldOverviewSuspendData);

    // re-fetch the data in the background after 2 seconds
    setTimeout(() => {
      fetchOverviewSuspend(false);
    }, 2000);
  }

  const handleSuspendResumeBot = (botId: string, action: "suspend" | "resume") => {
    if (action === "suspend") {
      suspendBot(botId);
    } else {
      resumeBot(botId);
    }

    // update the overviewSuspendData instantly
    let oldOverviewSuspendData = overviewSuspendData;
    oldOverviewSuspendData?.bots.forEach((bot) => {
      if (bot.id === botId) {
        bot.environments.forEach((environment) => {
          environment.status = action === "suspend" ? "Suspended" : "Active";
        })
      }
    })
    setOverviewSuspendData(oldOverviewSuspendData);

    // re-fetch the data in the background after 2 seconds
    setTimeout(() => {
      fetchOverviewSuspend(false);
    }, 2000);
  }

  const handleRerunSuiteRun = (suite_id: string, environment_id: string, concurrency_limit: number) => {
    // immediately show a toast to the user
    toast.info("Suite Run queued to run in the cloud and will begin shortly.");

    // send the api request to re-run the suite run
    executeSuiteRun(suite_id, environment_id, concurrency_limit).then(() => {
      // re-fetch the data in the background
      fetchOverviewCurrentlyRunning(false);
    })
  }

  const handleStopSuiteRun = (suiteRunId: string) => {

    // update only the items list while preserving recently_completed
    setOverviewCurrentlyRunningData(prev => prev ? {
      ...prev,
      items: prev.items.filter(item => item.suite_run_id !== suiteRunId),
      recently_completed: prev.recently_completed || []
    } : null);

    // send the api request to stop the suite run
    stopSuiteRun(suiteRunId).then(() => {
      // re-fetch the data in the background
      fetchOverviewCurrentlyRunning(false);
    })
  }

  const handleStopAllRuns = () => {
    // update only the items list while preserving recently_completed
    setOverviewCurrentlyRunningData(prev => prev ? {
      ...prev,
      items: [],
      recently_completed: prev.recently_completed || []
    } : null);

    // send the api request to stop all runs
    stopAllRuns().then(() => {
      // re-fetch the data in the background
      fetchOverviewCurrentlyRunning(false);
    })
  }

  // ######################## SEARCH PARAM HANDLING ########################

  const searchParams = useSearchParams();
  const router = useRouter();

  const searchParamTestId = searchParams?.get("test_id");
  const searchParamVariantId = searchParams?.get("variant_id");
  const searchParamBaselineId = searchParams?.get("baseline_id");
  const searchParamTestRunId = searchParams?.get("test_run_id");
  const searchParamVariantRunId = searchParams?.get("variant_run_id");
  const searchParamEvaluationId = searchParams?.get("evaluation_id");

  const searchParamEditVariants = searchParams?.get("edit_variants");
  const searchParamEditBaseline = searchParams?.get("edit_baseline");
  const searchParamViewTestRun = searchParams?.get("view_test_run");
  const searchParamSuiteRunId = searchParams?.get("suite_run_id");

  useEffect(() => {
    if (!userId) return;

    if (searchParamTestId) { setSelectedTestId(searchParamTestId); }
    if (searchParamTestRunId) { setSelectedTestRunId(searchParamTestRunId); }
    if (searchParamVariantId) { setSelectedVariantId(searchParamVariantId); }
    if (searchParamVariantRunId) { setSelectedVariantRunId(searchParamVariantRunId); }
    if (searchParamEvaluationId) { setSelectedEvaluationId(searchParamEvaluationId); }
    if (searchParamBaselineId) { setSelectedBaselineId(searchParamBaselineId); }

    if (searchParamSuiteRunId) {
      setSelectedSuiteRunId(searchParamSuiteRunId);
      setIsSuiteRunResultModal(true);
    }

    if (searchParamEditVariants) { setIsEditVariantModalOpen(true); }
    if (searchParamEditBaseline) { setIsEditBaselineModalOpen(true); }
    if (searchParamViewTestRun) { setIsTestResultModalOpen(true); }

    router.push("/app/dashboard");

  }, [searchParams, userId, organizationId]);

  // ########################################################################

  return (
    <div className="z-0 gap-6 h-full flex flex-col mainContainer py-8">
      <div className=" border-2 rounded-lg border-[#f0f0f0] dark:bg-[#212427] dark:border-[#434447] bg-white p-4">
        <h1 className="font-semibold font-poppin text-3xl dark:text-white text-dark">
          Overview Dashboard
        </h1>
        <p className="text-[#9e9fa0] font-poppin text-base font-normal mt-2 ">
          A bird&apos;s eye view of your bottest.ai account across all Bots, Suites, Environments, and Runs within your Organization.
        </p>
      </div>

      <CurrentlyRunningBlock
        isOverviewCurrentlyRunningLoading={isOverviewCurrentlyRunningLoading}
        overviewCurrentlyRunningData={overviewCurrentlyRunningData}
        handleStopAllRuns={handleStopAllRuns}
        handleStopSuiteRun={handleStopSuiteRun}
        setIsSuiteRunResultModal={setIsSuiteRunResultModal}
      />

      <RecentlyCompletedBlock
        isOverviewCurrentlyRunningLoading={isOverviewCurrentlyRunningLoading}
        overviewCurrentlyRunningData={overviewCurrentlyRunningData}
        setIsSuiteRunResultModal={setIsSuiteRunResultModal}
        handleRerunSuiteRun={handleRerunSuiteRun}
      />

      <ScheduledSuiteRunsBlock
        isOverviewScheduledSuiteRunsLoading={isOverviewScheduledSuiteRunsLoading}
        overviewScheduledSuiteRunsData={overviewScheduledSuiteRunsData}
      />

      <SuspendEnvironmentsBlock
        isOverviewSuspendLoading={isOverviewSuspendLoading}
        overviewSuspendData={overviewSuspendData}
        handleSuspendResumeEnvironment={handleSuspendResumeEnvironment}
        handleSuspendResumeBot={handleSuspendResumeBot}
      />

      <AllBotsSuitesBlock
        isOverviewAllLoading={isOverviewAllLoading}
        overviewAllData={overviewAllData}
        setIsSuiteRunResultModal={setIsSuiteRunResultModal}
      />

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

const CurrentlyRunningBlock = ({
  isOverviewCurrentlyRunningLoading,
  overviewCurrentlyRunningData,
  handleStopAllRuns,
  handleStopSuiteRun,
  setIsSuiteRunResultModal,
}: {
  isOverviewCurrentlyRunningLoading: boolean;
  overviewCurrentlyRunningData: OverviewCurrentlyRunning | null;
  handleStopAllRuns: () => void;
  handleStopSuiteRun: (suiteRunId: string) => void;
  setIsSuiteRunResultModal: (isSuiteRunResultModal: boolean) => void;
}) => {
  const {
    setSelectedBot,
    setSelectedSuite,
    setSelectedEnvironment,
    setSelectedSuiteRunId,
  } = useContext(GlobalStateContext) as GlobalStateType;

  return (
    <div className="w-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
      <header className="p-4 rounded-t-lg flex flex-row bg-white dark:bg-[#212427] border-b-2 border-[#f0f0f0] dark:border-[#434447]">
        <div className="flex flex-col">
          <h1 className="font-semibold font-poppin text-xl dark:text-white text-dark">
            Currently Running Suites
          </h1>
          <p className="text-[#9e9fa0] font-poppin text-sm font-normal mt-2 ">
            A view of all the Suites that are currently running in your Organization.
          </p>
        </div>
        {!(isOverviewCurrentlyRunningLoading || overviewCurrentlyRunningData?.items.length === 0) && (
          <CustomButton
            className="ml-auto text-white"
            variant="solid"
            color="blue"
            onClick={handleStopAllRuns}
          >
            <StopCircle size={17} />
            Stop All Suite Runs
          </CustomButton>
        )}
      </header>
      {(isOverviewCurrentlyRunningLoading || !overviewCurrentlyRunningData) ? (
        <div className="flex flex-col p-4">
          <Skeleton count={1} height={80} />
        </div>
      ) : (
        <div className="flex flex-col gap-2 m-2">
          {overviewCurrentlyRunningData.items.length > 0 ? overviewCurrentlyRunningData?.items.map((item, index) => (
            <div
              key={index}
              className="flex border items-center border-[#d0d0d0] w-full p-4 rounded-lg text-sm justify-between"
            >
              {item.suite_run_name ? (
                <div className="w-full">
                  <Tooltip.Provider skipDelayDuration={100}>
                    <Tooltip.Root delayDuration={100}>
                      <Tooltip.Trigger>
                        <div className="w-full opacity-60 hover:opacity-100 transition-all duration-200">
                          {item.suite_run_name}
                        </div>
                      </Tooltip.Trigger>
                      <Tooltip.Content
                        className="TooltipContent"
                        sideOffset={5}
                      >
                        <p>
                          {item.bot_name} - {item.suite_name} - {item.environment_name}
                        </p>
                      </Tooltip.Content>
                    </Tooltip.Root>
                  </Tooltip.Provider>
                </div>
              ) : (
                <div className="w-full">
                  {item.bot_name} - {item.suite_name} - {item.environment_name}
                </div>
              )}
              <ExecutionInfo item={item} />
              <div className="flex flex-row gap-4 items-center w-full">
                <StatusBar status={item.status} statusInfo={item.status_info || "0"} completedCount={item.completed_evaluations} totalCount={item.total_evaluations} passRate={0} />
                <ViewDetailsButton viewDetailsHandler={() => {
                  setSelectedBot({ id: item.bot_id, name: item.bot_name });
                  setSelectedSuite({ id: item.suite_id, name: item.suite_name });
                  setSelectedEnvironment({ id: item.environment_id, name: item.environment_name });
                  setSelectedSuiteRunId(item.suite_run_id);
                  setIsSuiteRunResultModal(true);
                }} />
                <StopRunningButton suiteRunId={item.suite_run_id} handleStopSuiteRun={handleStopSuiteRun} />
              </div>
            </div>
          )) : (
            <div className="flex flex-col p-4">
              <p className="text-center text-sm text-[#9e9fa0] dark:text-white/80">
                No currently running Suites.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const RecentlyCompletedBlock = ({
  isOverviewCurrentlyRunningLoading,
  overviewCurrentlyRunningData,
  setIsSuiteRunResultModal,
  handleRerunSuiteRun,
}: {
  isOverviewCurrentlyRunningLoading: boolean;
  overviewCurrentlyRunningData: OverviewCurrentlyRunning | null;
  setIsSuiteRunResultModal: (isSuiteRunResultModal: boolean) => void;
  handleRerunSuiteRun: (suite_id: string, environment_id: string, concurrency_limit: number) => void;
}) => {
  const {
    setSelectedBot,
    setSelectedSuite,
    setSelectedEnvironment,
    setSelectedSuiteRunId,
  } = useContext(GlobalStateContext) as GlobalStateType;

  return (
    <div className="w-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
      <header className="p-4 rounded-t-lg flex flex-row bg-white dark:bg-[#212427] border-b-2 border-[#f0f0f0] dark:border-[#434447]">
        <div className="flex flex-col">
          <h1 className="font-semibold font-poppin text-xl dark:text-white text-dark">
            Recently Completed Suite Runs
          </h1>
          <p className="text-[#9e9fa0] font-poppin text-sm font-normal mt-2 ">
            A list of your 5 most recently completed Suite Runs across all Bots, Suites, and Environments.
          </p>
        </div>
      </header>
      {(isOverviewCurrentlyRunningLoading || !overviewCurrentlyRunningData) ? (
        <div className="flex flex-col p-4">
          <Skeleton count={1} height={80} />
        </div>
      ) : (
        <div className="flex flex-col gap-2 m-2">
          {overviewCurrentlyRunningData.recently_completed.length > 0 ? overviewCurrentlyRunningData?.recently_completed.map((item, index) => (
            <div
              key={index}
              className="flex border items-center border-[#d0d0d0] w-full p-4 rounded-lg text-sm justify-between"
            >
              {item.suite_run_name ? (
                <div className="w-full">
                  <Tooltip.Provider skipDelayDuration={100}>
                    <Tooltip.Root delayDuration={100}>
                      <Tooltip.Trigger>
                        <div className="w-full opacity-60 hover:opacity-100 transition-all duration-200">
                          {item.suite_run_name}
                        </div>
                      </Tooltip.Trigger>
                      <Tooltip.Content
                        className="TooltipContent"
                        sideOffset={5}
                      >
                        <p>
                          {item.bot_name} - {item.suite_name} - {item.environment_name}
                        </p>
                      </Tooltip.Content>
                    </Tooltip.Root>
                  </Tooltip.Provider>
                </div>
              ) : (
                <div className="w-full">
                  {item.bot_name} - {item.suite_name} - {item.environment_name}
                </div>
              )}
              <ExecutionInfo item={item} />
              <div className="flex flex-row gap-4 items-center w-full">
                <StatusBar status={item.status} statusInfo={item.status_info || "0"} completedCount={item.completed_evaluations} totalCount={item.total_evaluations} passRate={item.pass_rate || 0} />
                <ViewDetailsButton viewDetailsHandler={() => {
                  setSelectedBot({ id: item.bot_id, name: item.bot_name });
                  setSelectedSuite({ id: item.suite_id, name: item.suite_name });
                  setSelectedEnvironment({ id: item.environment_id, name: item.environment_name });
                  setSelectedSuiteRunId(item.suite_run_id);
                  setIsSuiteRunResultModal(true);
                }} />
                <RerunButton
                  suite_id={item.suite_id}
                  environment_id={item.environment_id}
                  concurrency_limit={item.concurrency_limit || 10}
                  execution_environment={item.execution_environment}
                  handleRerunSuiteRun={handleRerunSuiteRun}
                />
              </div>
            </div>
          )) : (
            <div className="flex flex-col p-4">
              <p className="text-center text-sm text-[#9e9fa0] dark:text-white/80">
                No recently completed Suite Runs.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const ScheduledSuiteRunsBlock = ({
  isOverviewScheduledSuiteRunsLoading,
  overviewScheduledSuiteRunsData,
}: {
  isOverviewScheduledSuiteRunsLoading: boolean;
  overviewScheduledSuiteRunsData: OverviewScheduledSuiteRuns | null;
}) => {
  return (
    <div className="w-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
      <header className="p-4 rounded-t-lg flex flex-col justify-center bg-white dark:bg-[#212427] border-b-2 border-[#f0f0f0] dark:border-[#434447]">
        <h1 className="font-semibold font-poppin text-xl dark:text-white text-dark">
          Scheduled Suite Runs
        </h1>
        <p className="text-[#9e9fa0] font-poppin text-sm font-normal mt-2 ">
          {"Suite Runs that are scheduled to run on a recurring basis. You can manage and configure these schedules in the "}
          <a className="text-[#388aeb] hover:underline" href="/app/suite-runs" target="_blank">
            Suite Runs Dashboard
          </a>.
        </p>
      </header>
      {(isOverviewScheduledSuiteRunsLoading || !overviewScheduledSuiteRunsData) ? (
        <div className="p-4">
          <Skeleton count={1} height={80} />
        </div>
      ) : (
        <div className="flex flex-col gap-2 m-2">
          {overviewScheduledSuiteRunsData.items.length > 0 ? overviewScheduledSuiteRunsData?.items.map((item, index) => (
            <div
              key={index}
              className="flex border items-center border-[#d0d0d0] w-full p-4 rounded-lg text-sm justify-between"
            >
              <div className="w-full">
                {item.bot_name} - {item.suite_name} - {item.environment_name}
              </div>
              <div className="flex flex-row w-full justify-between items-center mx-10">
                <ScheduledIconInfo
                  icon={<History size={16} />}
                  full={`Suite Run last ran on ${moment.utc(item.last_ran_at).local().format("MMM D, h:mm A")}`}
                  short={moment.utc(item.last_ran_at).local().format("MMM D, h:mm A")}
                  className="opacity-70"
                />
                <ScheduledIconInfo
                  icon={<IterationCcw size={16} />}
                  full={`Suite Run next scheduled to run on ${moment.utc(item.next_run_at).local().format("MMM D, h:mm A")}`}
                  short={moment.utc(item.next_run_at).local().format("MMM D, h:mm A")}
                  className="opacity-90"
                />
              </div>
              <div className="w-full flex flex-row items-center gap-8 justify-end whitespace-nowrap">
                <ScheduledIconInfo
                  icon={<CalendarClock size={16} />}
                  full={
                    `Scheduled to run: ${cronScheduleToReadable(item.cron_schedule, item.timezone).charAt(0).toUpperCase()
                    + cronScheduleToReadable(item.cron_schedule, item.timezone).slice(1)}
                  `}
                  short={
                    (cronScheduleToReadable(item.cron_schedule, item.timezone).charAt(0).toUpperCase()
                      + cronScheduleToReadable(item.cron_schedule, item.timezone).slice(1)).length > 20 ?
                      (cronScheduleToReadable(item.cron_schedule, item.timezone).charAt(0).toUpperCase()
                        + cronScheduleToReadable(item.cron_schedule, item.timezone).slice(1)).slice(0, 20) + "..." :
                      (cronScheduleToReadable(item.cron_schedule, item.timezone).charAt(0).toUpperCase()
                        + cronScheduleToReadable(item.cron_schedule, item.timezone).slice(1))
                  }
                  className="font-semibold"
                />
                <ViewDetailsButton
                  text={"Modify Schedule"}
                  icon={<Settings size={16} />}
                  viewDetailsHandler={() => window.open(`/app/suite-runs?bot_id=${item.bot_id}&suite_id=${item.suite_id}&environment_id=${item.environment_id}&modify_schedule=true`, '_blank')}
                />
              </div>
            </div>
          )) : (
            <div className="flex flex-col p-4">
              <p className="text-center text-sm text-[#9e9fa0] dark:text-white/80">
                No Scheduled Suite Runs.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const SuspendEnvironmentsBlock = ({
  isOverviewSuspendLoading,
  overviewSuspendData,
  handleSuspendResumeEnvironment,
  handleSuspendResumeBot,
}: {
  isOverviewSuspendLoading: boolean;
  overviewSuspendData: OverviewSuspend | null;
  handleSuspendResumeEnvironment: (environmentId: string, action: "suspend" | "resume") => void;
  handleSuspendResumeBot: (botId: string, action: "suspend" | "resume") => void;
}) => {
  // Compute default open values directly
  const defaultOpenValues = overviewSuspendData?.bots
    .filter(bot => bot.environments.some(env => env.status === "Suspended"))
    .map(bot => bot.id) || [];

  return (
    <div className="w-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
      <header className="p-4 rounded-t-lg flex flex-col justify-center bg-white dark:bg-[#212427] border-b-2 border-[#f0f0f0] dark:border-[#434447]">
        <h1 className="font-semibold font-poppin text-xl dark:text-white text-dark">
          Environments
        </h1>
        <p className="text-[#9e9fa0] font-poppin text-sm font-normal mt-2 ">
          You can Suspend Environments to pause Suite Runs from executing in the Environment. Currently running and scheduled Suite Runs will continue
          once the Environment is resumed.
        </p>
      </header>
      {(isOverviewSuspendLoading || !overviewSuspendData) ? (
        <div className="p-4">
          <Skeleton count={1} height={80} />
        </div>
      ) : (
        <Accordion.Root
          className=""
          type="multiple"
          defaultValue={defaultOpenValues}
        >
          {overviewSuspendData.bots.map((bot, index) => (
            <Accordion.Item
              key={index}
              value={bot.id}
              className={`w-full ${index === 0 ? "" : "border-t border-[#d0d0d0]"}`}
            >
              <Accordion.Trigger className="w-full group py-6 px-6">
                <div className="flex flex-row justify-between w-full items-center">
                  <div className="flex items-center">
                    <ChevronDown
                      size={16}
                      className="mr-2 opacity-50 group-hover:opacity-100 transition-all duration-300 group-data-[state=open]:rotate-180"
                    />
                    <span className="font-semibold">{bot.name}</span>
                    <span className="text-[#9e9fa0] font-normal text-sm ml-2">
                      (
                      {bot.environments.length} Environment{bot.environments.length > 1 ? "s" : ""}
                      {bot.environments.filter((environment) => environment.status === "Active").length > 0 && (
                        <>
                          {" - "}
                          <span className="text-success">
                            {bot.environments.filter((environment) => environment.status === "Active").length} Active
                          </span>
                        </>
                      )}
                      {bot.environments.filter((environment) => environment.status === "Suspended").length > 0 && (
                        <>
                          {" - "}
                          <span className="text-danger">
                            {bot.environments.filter((environment) => environment.status === "Suspended").length} Suspended
                          </span>
                        </>
                      )}
                      )
                    </span>
                  </div>
                  {/* <div className="flex items-center gap-4">
                    {bot.environments.filter((environment) => environment.status === "Active").length > 0 &&(
                      <button
                        className="border border-black/30 dark:border-white/30 rounded-lg px-2 py-1 text-sm flex items-center gap-2 hover:border-danger hover:bg-dangerLight dark:hover:border-dangerLight dark:hover:bg-danger transition-all duration-200"
                        onClick={() => {handleSuspendResumeBot(bot.id, "suspend")}}
                      >
                        <CircleMinus size={16} />
                        Suspend All Environments
                      </button>
                    )}
                    {bot.environments.filter((environment) => environment.status === "Suspended").length > 0 &&(
                      <button
                        className="border border-black/30 dark:border-white/30 rounded-lg px-2 py-1 text-sm flex items-center gap-2 hover:border-success hover:bg-successLight dark:hover:border-successLight dark:hover:bg-success transition-all duration-200"
                        onClick={() => {handleSuspendResumeBot(bot.id, "resume")}}
                      >
                        <CircleFadingArrowUp size={16} />
                        Resume All Environments
                      </button>
                    )}
                  </div> */}
                </div>
              </Accordion.Trigger>
              <Accordion.Content
                className="AccordionContent border-t border-[#d0d0d0] px-4 bg-[#FDFCFA] dark:bg-[#212427]"
              >
                <div className="flex flex-col gap-2 py-4 mx-8 mb-4">
                  {bot.environments.map((environment, index) => (
                    <SuspendedEnvironmentItem
                      key={index}
                      environment={environment}
                      handleSuspendResumeEnvironment={handleSuspendResumeEnvironment}
                    />
                  ))}
                </div>
              </Accordion.Content>
            </Accordion.Item>
          ))}
        </Accordion.Root>
      )}
    </div>
  )
}

const AllBotsSuitesBlock = ({
  isOverviewAllLoading,
  overviewAllData,
  setIsSuiteRunResultModal,
}: {
  isOverviewAllLoading: boolean;
  overviewAllData: OverviewAll | null;
  setIsSuiteRunResultModal: (isSuiteRunResultModal: boolean) => void;
}) => {
  // State to track open accordion items
  const [openItems, setOpenItems] = useState<string[]>(() => {
    // Try to load initial state from localStorage on component mount
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('allBotsSuitesOpenItems');
      return saved ? JSON.parse(saved) : [];
    }
    return [];
  });

  // Update localStorage whenever openItems changes
  useEffect(() => {
    localStorage.setItem('allBotsSuitesOpenItems', JSON.stringify(openItems));
  }, [openItems]);

  // Handle accordion state changes
  const handleAccordionChange = (value: string[]) => {
    setOpenItems(value);
  };

  return (
    <div className="w-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
      <header className="p-4 rounded-t-lg flex flex-col justify-center bg-white dark:bg-[#212427] border-b-2 border-[#f0f0f0] dark:border-[#434447]">
        <h1 className="font-semibold font-poppin text-xl dark:text-white text-dark">
          All Test Suites
        </h1>
        <p className="text-[#9e9fa0] font-poppin text-sm font-normal mt-2 ">
          View all of the Test Suites across your Organization at a glance.
        </p>
      </header>
      {(isOverviewAllLoading || !overviewAllData) ? (
        <div className="p-4">
          <Skeleton count={1} height={80} />
        </div>
      ) : (
        <Accordion.Root
          className=""
          type="multiple"
          value={openItems}
          onValueChange={handleAccordionChange}
        >
          {overviewAllData.bots.map((bot, index) => (
            <Accordion.Item
              key={index}
              value={bot.id}
              className={`w-full ${index === 0 ? "" : "border-t border-[#d0d0d0]"}`}
            >
              <Accordion.Trigger className="w-full group py-6 px-6">
                <div className="flex flex-row w-full items-center">
                  <ChevronDown
                    size={16}
                    className="mr-2 opacity-50 group-hover:opacity-100 transition-all duration-300 group-data-[state=open]:rotate-180"
                  />
                  <div className="flex items-center">
                    <span className="font-semibold">{bot.name}</span>
                    <AllBotsSuitesItemStats item={bot} isBot={true} />
                  </div>
                </div>
              </Accordion.Trigger>
              <Accordion.Content
                className="AccordionContent border-t border-[#d0d0d0] px-4 bg-[#FDFCFA] dark:bg-[#212427]"
              >
                <div className="flex flex-col gap-2 py-4 mx-8 mb-4">
                  {bot.suites.map((suite, index) => (
                    <AllBotsSuitesItem
                      key={index}
                      botId={bot.id}
                      botName={bot.name}
                      suite={suite}
                      setIsSuiteRunResultModal={setIsSuiteRunResultModal}
                    />
                  ))}
                </div>
              </Accordion.Content>
            </Accordion.Item>
          ))}
        </Accordion.Root>
      )}
    </div>
  )
}


const AllBotsSuitesItem = ({
  botId,
  botName,
  suite,
  setIsSuiteRunResultModal,
}: {
  botId: string;
  botName: string;
  suite: OverviewAllSuite;
  setIsSuiteRunResultModal: (isSuiteRunResultModal: boolean) => void;
}) => {

  const {
    setSelectedBot,
    setSelectedSuite,
    setSelectedEnvironment,
    setSelectedSuiteRunId,
  } = useContext(GlobalStateContext) as GlobalStateType;

  return (
    <div className="flex flex-row justify-between items-center border border-[#d0d0d0] w-full rounded-lg p-4 bg-white dark:bg-[#212427]">
      <div className="w-full whitespace-nowrap text-sm font-semibold flex flex-row items-center gap-2">
        <Layers size={16} />
        <div>
          <div className="hidden 4xl:block">{suite.name}</div>
          <div className="hidden 2xl:block 4xl:hidden">
            {suite.name.length > 50 ? (
              <Tooltip.Provider skipDelayDuration={100}>
                <Tooltip.Root delayDuration={0}>
                  <Tooltip.Trigger asChild>
                    <div>{suite.name.slice(0, 50)}...</div>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black" sideOffset={5}>
                      {suite.name}
                      <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Tooltip.Provider>
            ) : suite.name}
          </div>
          <div className="hidden xl:block 2xl:hidden">
            {suite.name.length > 30 ? (
              <Tooltip.Provider skipDelayDuration={100}>
                <Tooltip.Root delayDuration={0}>
                  <Tooltip.Trigger asChild>
                    <div>{suite.name.slice(0, 30)}...</div>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black" sideOffset={5}>
                      {suite.name}
                      <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Tooltip.Provider>
            ) : suite.name}
          </div>
          <div className="xl:hidden">
            {suite.name.length > 20 ? (
              <Tooltip.Provider skipDelayDuration={100}>
                <Tooltip.Root delayDuration={0}>
                  <Tooltip.Trigger asChild>
                    <div>{suite.name.slice(0, 20)}...</div>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black" sideOffset={5}>
                      {suite.name}
                      <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Tooltip.Provider>
            ) : suite.name}
          </div>
        </div>
        <AllBotsSuitesItemStats item={suite} />
      </div>
      <div
        className="text-sm whitespace-nowrap"
      >
        <ViewDetailsButton
          text={"Go to Tests"}
          icon={<ExternalLink size={12} />}
          viewDetailsHandler={() => window.open(`/app/tests?bot_id=${botId}&suite_id=${suite.id}&environment_id=${suite.last_executed_environment_id}`, '_blank')}
        />
      </div>
      <div className="w-full whitespace-nowrap flex flex-row items-center gap-2 justify-end">
        {(suite.last_executed_suite_run_id && suite.last_executed_status && suite.last_executed_by && suite.last_executed_at && suite.last_executed_environment_name) ? (
          <>
            <div className="gap-2 items-center hidden 2xl:flex flex-row">
              <Tooltip.Provider skipDelayDuration={100}>
                <Tooltip.Root delayDuration={0}>
                  <Tooltip.Trigger asChild>
                    <div className="text-sm border px-2 py-1 rounded-lg flex flex-row items-center gap-2 border-[#d0d0d0] hover:shadow-md transition-all duration-200 cursor-pointer">
                      <CircleUser size={16} className="text-[#9e9fa0]" />
                      <p className="">
                        {moment.utc(suite.last_executed_at).local().format("MMM D, h:mm A")}
                      </p>
                    </div>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black text-xs text-center" sideOffset={5}>
                      Executed in <span className="font-semibold">{suite.last_executed_environment_name}</span>
                      <br />
                      by{" "}
                      <UserHover user_id={suite.last_executed_by} border={false} /> on {moment.utc(suite.last_executed_at).local().format("MMM D, h:mm A")}
                      <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Tooltip.Provider>
              <StatusBar status={suite.last_executed_status} statusInfo={suite.last_executed_status_info || "0"} completedCount={suite.last_executed_completed_evaluations || 0} totalCount={suite.last_executed_total_evaluations || 0} passRate={suite.last_executed_pass_rate || 0} />
              <ViewDetailsButton
                text={"View Suite Run"}
                icon={<ListChecks size={16} />}
                viewDetailsHandler={() => {
                  setSelectedBot({ id: botId, name: botName });
                  setSelectedSuite({ id: suite.id, name: suite.name });
                  setSelectedEnvironment({ id: suite.last_executed_environment_id || "", name: suite.last_executed_environment_name || "" });
                  setSelectedSuiteRunId(suite.last_executed_suite_run_id || "");
                  setIsSuiteRunResultModal(true);
                }}
              />
            </div>

            <div className="flex flex-row gap-2 items-center 2xl:hidden">
              <Tooltip.Provider skipDelayDuration={100}>
                <Tooltip.Root delayDuration={0}>
                  <Tooltip.Trigger asChild>
                    <div className="">
                      <StatusBar status={suite.last_executed_status} statusInfo={suite.last_executed_status_info || "0"} completedCount={suite.last_executed_completed_evaluations || 0} totalCount={suite.last_executed_total_evaluations || 0} passRate={suite.last_executed_pass_rate || 0} shortened={true} />
                    </div>
                  </Tooltip.Trigger>
                  <Tooltip.Portal>
                    <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black text-xs text-center" sideOffset={5}>
                      Executed in <span className="font-semibold">{suite.last_executed_environment_name}</span>
                      <br />
                      by{" "}
                      <UserHover user_id={suite.last_executed_by} border={false} /> on {moment.utc(suite.last_executed_at).local().format("MMM D, h:mm A")}
                      <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                    </Tooltip.Content>
                  </Tooltip.Portal>
                </Tooltip.Root>
              </Tooltip.Provider>
              <ViewDetailsButton
                text={"View Suite Run"}
                viewDetailsHandler={() => {
                  setSelectedBot({ id: botId, name: botName });
                  setSelectedSuite({ id: suite.id, name: suite.name });
                  setSelectedEnvironment({ id: suite.last_executed_environment_id || "", name: suite.last_executed_environment_name || "" });
                  setSelectedSuiteRunId(suite.last_executed_suite_run_id || "");
                  setIsSuiteRunResultModal(true);
                }}
              />
            </div>
          </>
        ) : (
          <>
            <div className="text-xs text-[#9e9fa0] font-normal border border-[#9e9fa0] rounded-lg px-2 py-1">
              Has Not Been Run Yet
            </div>
          </>
        )}
      </div>
    </div>
  )
}

const AllBotsSuitesItemStats = ({
  item,
  isBot
}: {
  item: OverviewAllBot | OverviewAllSuite;
  isBot?: boolean;
}) => {
  // Type guard to narrow item type when isBot is true
  const botItem = isBot ? item as OverviewAllBot : null;
  const iconSize = isBot ? 16 : 14;

  return (
    <div className={`
      flex flex-row items-center gap-2 mx-4 font-normal
      ${isBot ? "text-sm" : "text-xs"}
    `}>
      {isBot && botItem && (
        <>
          <SubTag icon={<Layers size={iconSize} />} amount={botItem.suites.length} name="Suite" />
          <SubTag icon={<AppWindow size={iconSize} />} amount={botItem.environment_count} name="Environment" />
        </>
      )}
      <SubTag icon={<ShieldCheck size={iconSize} />} amount={item.test_count} name="Test" />
      <SubTag icon={<MessageCircleQuestion size={iconSize} />} amount={item.variant_count} name="Variant" />
      <SubTag icon={<Repeat1 size={iconSize} />} amount={item.iteration_count} name="Iteration" />
      <SubTag icon={<Languages size={iconSize} />} amount={item.unique_languages.length} name="Unique Language" />
    </div>
  )
}

const SubTag = ({
  icon,
  amount,
  name
}: {
  icon: React.ReactNode;
  amount: number;
  name: string;
}) => {
  return (
    <Tooltip.Provider skipDelayDuration={100}>
      <Tooltip.Root delayDuration={0}>
        <Tooltip.Trigger asChild>
          <div className="flex flex-row items-center gap-1 px-2 py-1 text-[#9e9fa0]">
            <span className="">
              {icon}
            </span>
            <span className="">
              {amount}
            </span>
          </div>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black text-center" sideOffset={5}>
            {amount} {name}{amount !== 1 ? 's' : ''}
            <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}


const SuspendedEnvironmentItem = ({
  environment,
  handleSuspendResumeEnvironment
}: {
  environment: OverviewSuspendEnvironment,
  handleSuspendResumeEnvironment: (environmentId: string, action: "suspend" | "resume") => void
}) => {
  return (
    <div className="flex flex-row justify-between items-center border border-[#d0d0d0] w-full rounded-xl p-4 bg-white dark:bg-[#212427]">
      <div className="text-sm font-semibold flex flex-row items-center gap-2">
        <AppWindow size={16} />
        <div>
          {environment.name}
        </div>
        <span className="font-light ml-2 text-xs">
          (<a className="text-[#388aeb] hover:underline" href={environment.url} target="_blank">{environment.url}</a>)
        </span>
      </div>
      <div className="flex flex-row items-center gap-4">
        {environment.status_last_changed_at && environment.status_last_changed_by && (
          <Tooltip.Provider skipDelayDuration={100}>
            <Tooltip.Root delayDuration={0}>
              <Tooltip.Trigger asChild>
                <div className="flex opacity-50 hover:opacity-100 cursor-pointer transition-all duration-200">
                  <CircleUser size={22} strokeWidth={1.2} />
                </div>
              </Tooltip.Trigger>
              <Tooltip.Portal>
                <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black text-xs text-center" sideOffset={5}>
                  Environment {environment.status === "Active" ? "Resumed" : "Suspended"} by <UserHover user_id={environment.status_last_changed_by} border={false} />
                  <br />
                  on {moment.utc(environment.status_last_changed_at).local().format("MMM D, h:mm A")}
                  <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>
          </Tooltip.Provider>
        )}

        <div className={`
          border text-xs text-black
          ${environment.status === "Active" ? "bg-successLight border-success/50" : "bg-dangerLight border-danger/50"}
          rounded-lg px-2 py-1
        `}>
          {environment.status}
        </div>
        <button
          className={`
            cursor-pointer text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white
            transition-all duration-200 border px-2 py-1 rounded-lg text-xs flex flex-row items-center gap-2
            border-black/50 dark:border-white/50 hover:border-black dark:hover:border-white
            `}
          onClick={() => {
            handleSuspendResumeEnvironment(environment.id, environment.status === "Active" ? "suspend" : "resume");
          }}
        >
          {environment.status === "Active" ? (
            <CircleMinus size={14} />
          ) : (
            <CircleFadingArrowUp size={14} />
          )}
          {environment.status === "Active" ? "Suspend Environment" : "Resume Environment"}
        </button>
      </div>
    </div>
  )
}

const ScheduledIconInfo = ({
  icon,
  full,
  short,
  className
}: {
  icon: React.ReactNode,
  full: string,
  short: string,
  className?: string
}) => {
  return (
    <div className={`${className} cursor-pointer text-black/70 dark:text-white/70 hover:text-black dark:hover:text-white transition-all duration-200`}>
      <Tooltip.Provider skipDelayDuration={100}>
        <Tooltip.Root delayDuration={0}>
          <Tooltip.Trigger asChild>
            <div className="flex flex-row gap-2 items-center">
              {icon}
              <p className="text-xs 2xl:text-sm">{short}</p>
            </div>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black" sideOffset={5}>
              {full}
              <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>
    </div>
  )
}

const ExecutionInfo = ({ item }: { item: OverviewCurrentlyRunningSub }) => {
  return (
    <div
      className="text-black/60 flex items-center gap-2 whitespace-nowrap"
    >
      <div className="hidden 2xl:inline">
        <div className="text-sm">
          {"Executed by "}
          <UserHover user_id={item.created_by} border={false} />
          {" at "}
          {moment.utc(item.created_at).local().format("MMM D, h:mm A")}
          {" ("}
          {moment.duration(moment().diff(moment.utc(item.created_at))).humanize()}
          {" ago)"}
        </div>
      </div>
      <div className="2xl:hidden">
        <div className="text-sm">
          <UserHover user_id={item.created_by} border={false} />
          {" - "}
          {moment.utc(item.created_at).local().format("MMM D, h:mm A")}
        </div>
      </div>
    </div>
  )
}

const RerunButton = ({
  suite_id,
  environment_id,
  concurrency_limit,
  execution_environment,
  handleRerunSuiteRun
}: {
  suite_id: string,
  environment_id: string,
  concurrency_limit: number,
  execution_environment: string,
  handleRerunSuiteRun: (suite_id: string, environment_id: string, concurrency_limit: number) => void
}
) => {

  if (execution_environment == "cloud") {
    return (
      <Tooltip.Provider skipDelayDuration={100}>
        <Tooltip.Root delayDuration={100}>
          <Tooltip.Trigger asChild>
            <button
              className="text-black transition-all duration-200 rounded-full border border-black/60 p-1 hover:border-black"
              onClick={() => handleRerunSuiteRun(suite_id, environment_id, concurrency_limit)}
            >
              <RefreshCw size={12} strokeWidth={1.5} />
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black">
              Re-run Suite Run
              <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>
    )
  } else {
    return (
      <Tooltip.Provider skipDelayDuration={100}>
        <Tooltip.Root delayDuration={100}>
          <Tooltip.Trigger asChild>
            <button
              className="text-black transition-all duration-200 rounded-full border border-black/30 p-1 cursor-not-allowed"
              onClick={() => {}}
            >
              <RefreshCw size={12} strokeWidth={1.5} />
            </button>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black">
              Re-run Suite Run (disabled for local execution)
              <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>
    )
  }
}


const StopRunningButton = ({ suiteRunId, handleStopSuiteRun }: { suiteRunId: string, handleStopSuiteRun: (suiteRunId: string) => void }) => {
  return (
    <Tooltip.Provider skipDelayDuration={100}>
      <Tooltip.Root delayDuration={100}>
        <Tooltip.Trigger asChild>
          <button
            className="text-black/60 hover:text-black transition-all duration-200"
            onClick={() => handleStopSuiteRun(suiteRunId)}
          >
            <StopCircle size={24} strokeWidth={1.2} />
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black">
            Stop Suite Run
            <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}

export default OverviewDashboard;
