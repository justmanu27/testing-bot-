/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
"use client";
import React, { useContext, useEffect, useState } from "react";
import { GlobalStateType } from "../../../utils/typesInterface";
import { GlobalStateContext } from "../../../globalState";
import { Box, Grid } from "@radix-ui/themes";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import useSuccessChart from "../../../hooks/useSuccessChart";
import usePerformanceChart from "../../../hooks/usePerformanceChart";
import useUsageChart from "../../../hooks/useUsageChart";
import dynamic from "next/dynamic";
import useBots from "../../../hooks/useBots";
import useSuites from "../../../hooks/useSuites";
import useEnvironment from "../../../hooks/useEnvironment";
import SelectBotSuiteEnv from "../../components/selectBotSuiteEnv";
import ModalsHandler from "../../components/modalsHandler";

const EvaluationPerformedChart = dynamic(
  () => import("../../components/analyticsCharts/success/evaluationPerformChart"),
  { ssr: false }
);
const TestResultChart = dynamic(
  () => import("../../components/analyticsCharts/success/testResultChart"),
  { ssr: false }
);
const EvaluationPassChart = dynamic(
  () => import("../../components/analyticsCharts/success/evaluationPassChart"),
  { ssr: false }
);
const HighBoxPlotChart = dynamic(
  () => import("../../components/analyticsCharts/performance/highBoxPlotChart"),
  { ssr: false }
);

const SuiteRunPerformanceChart = dynamic(
  () => import("../../components/analyticsCharts/performance/suiteRunPerfomanceChart"),
  { ssr: false }
);

const UsageTestRunPerformedChart = dynamic(
  () => import("../../components/analyticsCharts/usage/testRunPerformChart"),
  { ssr: false }
);

const Analytics = () => {

  const {
    selectedBot,
    setSelectedBot,
    selectedSuite,
    setSelectedSuite,
    setSuiteLists,
    selectedEnvironment,
    setSelectedEnvironment,
    setEnvironmentLists,
    botLists,
    suiteLists,
    environmentLists,
    userId,
    organizationId,
  } = useContext(GlobalStateContext) as GlobalStateType;

  const { fetchBots } = useBots(setSelectedBot);
  const { fetchSuites, isSuitesLoading } = useSuites(setSelectedSuite);
  const { fetchEnvironment, isEnvironmentsLoading } = useEnvironment(setSelectedEnvironment);
  const {
    fetchSuccessChart,
    successChartData,
    isLoading: successLoading,
  } = useSuccessChart();
  const {
    fetchPerformanceChart,
    performanceChartData,
    isLoading: performanceLoading,
  } = usePerformanceChart();
  const {
    fetchUsageChart,
    usageChartData,
    isLoading: usageLoading,
  } = useUsageChart();

  useEffect(() => {
    fetchBots();
  }, [userId, organizationId]);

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
    fetchEnvironment(selectedBot.id);
  }, [selectedBot]);

  useEffect(() => {
    if (!selectedSuite || !selectedEnvironment) return;
    if (isSuitesLoading || isEnvironmentsLoading) return;
    if (!selectedSuite.id || !selectedEnvironment.id) return;

    fetchSuccessChart(selectedSuite?.id, selectedEnvironment?.id);
    fetchPerformanceChart(selectedSuite?.id, selectedEnvironment?.id);
    fetchUsageChart(selectedSuite?.id, selectedEnvironment?.id);

  }, [selectedSuite, selectedEnvironment]);

  const [isBotsModalOpen, setIsBotsModalOpen] = useState<boolean>(false);
  const [isSuiteModalOpen, setIsSuiteModalOpen] = useState<boolean>(false);
  const [isEnvironmentModalOpen, setIsEnvironmentModalOpen] = useState<boolean>(false);
  const [isTestResultModalOpen, setIsTestResultModalOpen] = useState<boolean>(false);
  const [isEditTestModalOpen, setIsEditTestModalOpen] = useState<boolean>(false);
  const [isEditBaselineModalOpen, setIsEditBaselineModalOpen] = useState<boolean>(false);
  const [isEditVariantModalOpen, setIsEditVariantModalOpen] = useState<boolean>(false);
  const [isSuiteRunResultModal, setIsSuiteRunResultModal] = useState<boolean>(false);
  const [isEditSuiteSettingsModalOpen, setIsEditSuiteSettingsModalOpen] = useState<boolean>(false);

  return (
    <div className="z-0 gap-5 h-full flex flex-col mainContainer">
      <div className=" border-2 rounded-lg border-[#f0f0f0] dark:bg-[#212427] dark:border-[#434447] bg-white mt-8">
        <div className="py-4 px-4 border-b-2 border-[#f0f0f0] dark:border-b dark:border-[#434447]">
          <h1 className="font-semibold font-poppin text-3xl dark:text-white text-dark">
            Trending Analytics
          </h1>
          <p className="text-[#9e9fa0] font-poppin text-base font-normal mt-2 ">
            Analytics in the Success and Performance sections will <span className="font-semibold">only show data gathered from Suite Runs performed with the selected Bot,
              Suite, and Environment.</span> Suite Runs outside of the currently selected Suite and Environment will not be included in the shown data.
          </p>
        </div>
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

      <div
        className={`
        flex-1
        bg-[#fdfcfa] ${!selectedSuite || !selectedEnvironment
            ? "dark:bg-[#212427]"
            : "dark:bg-[#2a2d30]"
          }
         rounded-lg border-[#f0f0f0] dark:border-[#434447] mb-4
         `}
      >
        <div>
          <Grid
            columns={{ initial: "2", md: "1", lg: "2", sm: "1" }}
            gap="22px"
            className="mb-2"
          >
            <Box className="border-2 rounded-lg h-full bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
              <header className="p-4 rounded-t-lg flex flex-col justify-center bg-white dark:bg-[#212427] border-b-2 border-[#f0f0f0] dark:border-[#434447]">
                <h1 className="font-semibold font-poppin text-xl dark:text-white text-dark">
                  Success
                </h1>
                <p className="text-[#9e9fa0] font-poppin text-sm font-normal mt-1 ">
                  How your chatbot is trending over time with Pass/Fail rates, running {selectedSuite?.name} on {selectedEnvironment?.name}
                </p>
              </header>
              {(successLoading || !successChartData) ? (
                <div className=" flex flex-col gap-2 px-4 py-2 border-[#f0f0f0] dark:border-[#434447] ">
                  <Skeleton count={1} height={300} />
                  <Skeleton count={1} height={300} />
                  <Skeleton count={1} height={300} />
                </div>
              ) : (
                <div className="px-4 py-5">
                  <div className="dark:bg-white border-b-2 pb-4 border-[#f0f0f0]">
                    <EvaluationPassChart
                      suiteRun={successChartData?.suite_run_ids || []}
                      evaluationPassRates={
                        successChartData?.evaluation_pass_rates || []
                      }
                      suiteRunNames={
                        successChartData?.suite_run_names || []
                      }
                    />
                  </div>
                  <div className="dark:bg-white border-b-2 pb-4 mt-8 border-[#f0f0f0]">
                    <TestResultChart
                      suiteRun={successChartData?.suite_run_ids || []}
                      suiteRunNames={
                        successChartData?.suite_run_names || []
                      }
                      testStatuses={successChartData?.test_statuses || []}
                    />
                  </div>
                  <div className="dark:bg-white mt-8">
                    <EvaluationPerformedChart
                      suiteRun={successChartData?.suite_run_ids || []}
                      evaluationsPerformed={
                        successChartData?.evaluations_performed || []
                      }
                      suiteRunNames={
                        successChartData?.suite_run_names || []
                      }
                    />
                  </div>
                </div>
              )}
            </Box>
            <Box className="flex flex-col gap-7">
              <div className="bg-white dark:bg-black border-2 rounded-lg border-[#f0f0f0] dark:border-[#434447]">
                <header className="p-4 rounded-t-md flex flex-col justify-center bg-white dark:bg-[#212427]  border-b-2 border-[#f0f0f0] dark:border-[#434447]">
                  <h1 className="font-semibold font-poppin text-xl dark:text-white text-dark">
                    Performance
                  </h1>
                  <p className="text-[#9e9fa0] font-poppin text-sm font-normal mt-1 ">
                    How your chatbot is trending with response times, running {selectedSuite?.name} on {selectedEnvironment?.name}
                  </p>
                </header>
                {(performanceLoading || !performanceChartData) ? (
                  <div className="flex flex-col gap-2 px-4 py-2">
                    <Skeleton count={1} height={300} />
                    <Skeleton count={1} height={300} />
                  </div>
                ) : (
                  <div className="px-4 py-5">
                    <div className="dark:bg-white border-b-2 pb-4 border-[#f0f0f0]">
                      <HighBoxPlotChart
                        highBoxPlotData={performanceChartData}
                      />
                    </div>
                    <div className="dark:bg-white mt-8">
                      <SuiteRunPerformanceChart
                        suiteRunNames={performanceChartData?.suite_run_names || []}
                        completionTimes={performanceChartData?.completion_times || []}
                      />
                    </div>
                  </div>
                )}
              </div>
              <div className="bg-white dark:bg-[#212427] border-2 rounded-lg border-[#f0f0f0] dark:border-[#434447]">
                <header className="p-4 rounded-t-lg flex flex-col justify-center bg-white dark:bg-[#212427] border-b-2 border-[#f0f0f0] dark:border-[#434447]">
                  <h1 className="font-semibold font-poppin text-xl dark:text-white text-dark">
                    Usage
                  </h1>
                  <p className="text-[#9e9fa0] font-poppin text-sm font-normal mt-1 ">
                    How your usage is trending over time, running {selectedSuite?.name} on {selectedEnvironment?.name}
                  </p>
                </header>
                {(usageLoading || !usageChartData) ? (
                  <div className="mb-2 px-3 py-2">
                    <Skeleton count={1} height={210} />
                  </div>
                ) : (
                  <div className="px-4 py-4">
                    <div className="dark:bg-white dark:mb-2">
                      <UsageTestRunPerformedChart
                        testRuns={usageChartData?.test_runs || []}
                      />
                    </div>
                  </div>
                )}
              </div>
            </Box>
          </Grid>
        </div>
      </div>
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

export default Analytics;
