/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */
"use client";

import React, { useCallback, useContext, useEffect, useState } from "react";
import {
  EnvironmentType,
  GlobalStateType,
  SuiteType,
  TestType,
} from "../../../utils/typesInterface";
import TestItem from "../../components/testItem";
import { filterOptions, getStatuses } from "../../../utils/common";
import _ from "lodash";
import useTests from "../../../hooks/useTests";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import { Box, Grid } from "@radix-ui/themes";
import useSuiteRuns from "../../../hooks/useSuiteRuns";
import { GlobalStateContext } from "../../../globalState";
import CustomButton from "../../../elements/button";
import CustomInput from "../../../elements/input";
import Image from "next/image";
import useBots from "../../../hooks/useBots";
import useSuites from "../../../hooks/useSuites";
import useEnvironment from "../../../hooks/useEnvironment";
import { useSearchParams, useRouter } from "next/navigation";
import OnboardingModal from "../../components/modals/onboardingModal";
import * as heroLottie from "../../components/hero.json";
import Lottie from "lottie-react";
import RunSuiteButton from "../../components/runSuiteButton";
import SelectBotSuiteEnv from "../../components/selectBotSuiteEnv";
import UserHover from "../../components/userHover";
import AddTestButton from "../../components/addTestButton";
import ModalsHandler from "../../components/modalsHandler";
import GenerateSuiteFromCSV from "@/app/components/modals/generateSuiteFromCSV";
import useAddSuite from "@/hooks/useAddSuite";

const TestsPage = () => {
  // ######################## Data pulled from hooks/state ########################
  const router = useRouter();
  const {
    isApiLoading,
    testData,
    botLists,
    suiteLists,
    environmentLists,
    selectedBot,
    setSelectedBot,
    selectedSuite,
    setSelectedSuite,
    selectedEnvironment,
    setSelectedEnvironment,
    setSuiteLists,
    setEnvironmentLists,
    setTestData,
    userId,
    organizationId,
    loaderMessage,
    setSelectedTestId,
    setSelectedVariantId,
    setSelectedBaselineId,
    setSelectedTestRunId,
    setSelectedVariantRunId,
    setSelectedEvaluationId,
  } = useContext(GlobalStateContext) as GlobalStateType;
  const { fetchTests, isTestsLoading } = useTests();
  const { suiteTestRuns, suiteRunData, fetchSuiteRuns } = useSuiteRuns();
  const { generateSuiteFromCSV } = useAddSuite();

  // ######################## UseState data ########################

  const [lastRefreshTime, setLastRefreshTime] = useState<number | null>(null);
  const [filteredData, setFilteredData] = useState<TestType[] | null | undefined>(null);
  const [hasDataFetched, setHasDataFetched] = useState<boolean>(false);
  const [isSuiteReady, setIsSuiteReady] = useState(true);
  const [filters, setFilters] = useState({ tab: "View all", });
  const [searchFilter, setSearchFilter] = useState<string>("");

  // modal states
  const [isOnboardingModalOpen, setIsOnboardingModalOpen] = useState(false);
  const [isBotsModalOpen, setIsBotsModalOpen] = useState<boolean>(false);
  const [isSuiteModalOpen, setIsSuiteModalOpen] = useState<boolean>(false);
  const [isEnvironmentModalOpen, setIsEnvironmentModalOpen] = useState<boolean>(false);
  const [isTestResultModalOpen, setIsTestResultModalOpen] = useState<boolean>(false);
  const [isEditTestModalOpen, setIsEditTestModalOpen] = useState<boolean>(false);
  const [isEditBaselineModalOpen, setIsEditBaselineModalOpen] = useState<boolean>(false);
  const [isEditVariantModalOpen, setIsEditVariantModalOpen] = useState<boolean>(false);
  const [isEditSuiteSettingsModalOpen, setIsEditSuiteSettingsModalOpen] = useState<boolean>(false);
  const [isGenerateSuiteFromCSVModalOpen, setIsGenerateSuiteFromCSVModalOpen] = useState<boolean>(false);

  // ######################## UseEffect functions ########################

  // Fetch bots when the user or organization changes
  useEffect(() => {
    if (!userId) return;

    fetchBots();
  }, [userId, organizationId]);

  // Set hasDataFetched to true when the api is loaded
  useEffect(() => {
    if (isApiLoading) {
      setHasDataFetched(true);
    }
  }, [isApiLoading]);

  // if selectedSuite is not ready, fetch the suite every 5 seconds
  useEffect(() => {
    if (!selectedSuite) return;
    if ((selectedSuite as SuiteType)?.status === "Ready") {
      setIsSuiteReady(true);
      return;
    };
    setIsSuiteReady(false);
    const interval = setInterval(() => {
      fetchSuite((selectedSuite as SuiteType)?.id).then((suite) => {
        setSelectedSuite(suite);
      });
    }, 10_000);
    return () => clearInterval(interval);
  }, [selectedSuite]);

  // Handle search filter
  useEffect(() => {
    if (!searchFilter) {
      setFilteredData(testData);
      return;
    };
    handleFilteredData(searchFilter);
  }, [searchFilter]);

  // Handle filtering test data
  useEffect(() => {
    if (!testData) return;
    handleFilteredData(searchFilter);
  }, [testData]);

  // Refetch data when bot changes
  useEffect(() => {
    if (!selectedBot) {
      setSelectedSuite(null);
      setSelectedEnvironment(null);
      setSuiteLists([]);
      setEnvironmentLists([]);
      setFilteredData(null);
      setTestData(null);
      return;
    };
    setSuiteLists([]);
    setEnvironmentLists([]);
    setSelectedSuite(null);
    setSelectedEnvironment(null);

    fetchSuites(selectedBot?.id);
    fetchEnvironment(selectedBot.id);
  }, [selectedBot]);

  // Refetch data when Suite/Environment changes
  useEffect(() => {
    if (!isSuiteReady && testData) {
      return;
    }
    if (!selectedSuite || !selectedEnvironment) return;
    if (isSuitesLoading || isEnvironmentsLoading) return;

    setFilteredData(null);
    setTestData(null);

    fetchTests(selectedSuite?.id, selectedEnvironment?.id);
    fetchSuiteRuns(selectedSuite?.id, selectedEnvironment?.id);
  }, [selectedSuite, selectedEnvironment]);

  // refresh data when the test result modal is closed
  useEffect(() => {
    if (!isTestResultModalOpen) {
      refreshTestData();
    }
  }, [isTestResultModalOpen]);

  // Refresh test status data every 5 seconds if any test is running, and 30 seconds if no test is running
  // Won't refresh if tab is not focused or modal is open
  useEffect(() => {
    if (!testData || !selectedSuite?.id || !selectedEnvironment?.id) return;

    const checkAndUpdateInterval = () => {
      const runningTests = testData.some((item) => item.status === "Running");
      const intervalTime = runningTests ? 5000 : 30000;

      return setInterval(() => {
        if (document.visibilityState === "visible" && !isEditTestModalOpen && !isEditBaselineModalOpen && !isEditVariantModalOpen && !isTestResultModalOpen) {
          fetchTests(selectedSuite?.id, selectedEnvironment?.id, isTestsLoading);
          fetchSuiteRuns(selectedSuite?.id, selectedEnvironment?.id);
        }
      }, intervalTime);
    };

    let interval = checkAndUpdateInterval();

    const intervalChecker = setInterval(() => {
      clearInterval(interval);
      interval = checkAndUpdateInterval();
    }, 30000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && !isEditTestModalOpen && !isEditBaselineModalOpen && !isEditVariantModalOpen && !isTestResultModalOpen) {
        fetchTests(selectedSuite?.id, selectedEnvironment?.id, isTestsLoading);
        fetchSuiteRuns(selectedSuite?.id, selectedEnvironment?.id);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      clearInterval(intervalChecker);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [testData, isEditTestModalOpen, isEditBaselineModalOpen, isEditVariantModalOpen, isTestResultModalOpen]);

  // reset the body pointer events when TestResultModal is closed
  useEffect(() => {
    if (!isTestResultModalOpen) {
      document.body.style.pointerEvents = "";
    }
  }, [isTestResultModalOpen]);

  // ######################## Helper functions ########################

  const onSubmitGenerateSuiteFromCSV = (file: File, suiteName: string, suiteId?: string) => {
    if (!selectedBot?.id) return;
    generateSuiteFromCSV(selectedBot?.id, suiteName || `CSV Generated Suite (${file.name})`, file, suiteId);
  }

  const filterData = (status: string) => {
    if (status === "View all") {
      return testData;
    }
    const filteredItems = testData?.filter((item: TestType) => {
      return item.status === status;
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

  const handleFilteredData = useCallback(
    _.debounce((value: string) => {
      if (value.trim() === "") {
        setFilteredData(filterData(filters?.tab));
      } else {
        const filteredTest = testData?.filter((item) =>
          item?.name.toLowerCase().includes(value.toLowerCase())
        );
        setFilteredData(filteredTest);
      }
    }, 250),
    [testData, filters]
  );

  const countStatus = (status: string) => {
    return suiteTestRuns?.filter((test) => test?.status === status).length;
  };

  const countMixedPercent = () => {
    // go through all mixed tests and average their pass_rate
    const mixedTests = suiteTestRuns?.filter((test) => test?.status === "Mixed");
    const totalPassRate = mixedTests?.reduce((acc, test) => acc + (test?.pass_rate || 0), 0);
    return Math.max(Math.min(totalPassRate / mixedTests?.length * 100, 99), 1).toFixed(0);
  }

  const countFullPassPercent = () => {
    // go through all tests and average their pass_rate
    // mixed tests should use pass rate
    const mixedTests = suiteTestRuns?.filter((test) => test?.status === "Mixed");
    // pass tests should use 1
    const passTests = suiteTestRuns?.filter((test) => test?.status === "Pass");
    // fail tests should use 0
    const failTests = suiteTestRuns?.filter((test) => test?.status === "Fail");

    const totalLength = mixedTests?.length + passTests?.length + failTests?.length;

    // sum all the pass rates
    if (totalLength === 0) return 0;

    const totalPassRate = (
      mixedTests?.reduce((acc, test) => acc + (test?.pass_rate || 0), 0) + passTests?.length) / totalLength;

    return (totalPassRate * 100).toFixed(0);
  }

  const generateStatusDisplayWithCommas = () => {
    const statusDisplays = getStatuses
      .filter((status) => countStatus(status) > 0)
      .map((status) => (
        <span
          key={status}
          className={`${status === "Pass"
            ? "text-success"
            : status === "Mixed"
              ? "text-[#E7C200]"
              : status === "Fail"
                ? "text-danger"
                : status === "Error"
                  ? "text-[#9e0202]"
                  : status === "Running"
                    ? "text-[#388aeb]"
                    : status === "Skipped" || status === "Stopped"
                      ? "text-[#212427]"
                      : ""
            } font-medium font-poppin`}
        >
          {status == "Mixed" ? (
            <>
              {countStatus(status)} {status} ({countMixedPercent()}% pass rate)
            </>
          ) : (
            <>
              {countStatus(status)} {status}
            </>
          )}
        </span>
      ));

    const displayWithCommas = statusDisplays.reduce(
      (acc: (React.ReactNode | string)[], curr: React.ReactNode, index: number) => {
        const isSecondLastitem = index === statusDisplays.length - 2;
        const isLastitem = index === statusDisplays.length - 1;
        const separator = isSecondLastitem ? " and " : isLastitem ? "." : ", ";
        return acc.concat(curr, separator);
      },
      [] as (React.ReactNode | string)[]
    );

    return displayWithCommas;
  };

  // Won't refresh if refreshed within the last 3 seconds
  const refreshTestData = (onComplete?: () => void) => {
    if (!testData || !selectedSuite?.id || !selectedEnvironment?.id) return;
    if (!isSuiteReady) return;
    const currentTime = Date.now();
    if (lastRefreshTime && currentTime - lastRefreshTime < 3000) return;
    setLastRefreshTime(currentTime);

    // Refresh the test data after a 0.5 second delay
    setTimeout(() => {
      fetchTests(selectedSuite?.id, selectedEnvironment?.id, isTestsLoading, onComplete);
      fetchSuiteRuns(selectedSuite?.id, selectedEnvironment?.id, 1, 1, false, onComplete);
    }, 500);
  };

  // ######################## SEARCH PARAM HANDLING ########################

  const searchParams = useSearchParams();

  // Bot/Suite/Environment
  const searchParamBotId = searchParams?.get("bot_id");
  const searchParamSuiteId = searchParams?.get("suite_id");
  const searchParamEnvId = searchParams?.get("environment_id");
  const { fetchBots } = useBots(setSelectedBot, searchParamBotId);
  const { fetchSuites, fetchSuite, isSuitesLoading } = useSuites(setSelectedSuite, searchParamSuiteId);
  const { fetchEnvironment, isEnvironmentsLoading } = useEnvironment(setSelectedEnvironment, searchParamEnvId);

  const isOnboarding = searchParams?.get("onboarding");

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

  useEffect(() => {
    if (!userId) return;

    if (isOnboarding) { setIsOnboardingModalOpen(true); }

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

    router.push("/app/tests");

  }, [searchParams, userId, organizationId]);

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
      <div className="flex-1 bg-white dark:bg-[#212427] border-2 rounded-lg border-[#f0f0f0] dark:border-[#434447] mb-8" id="flex-container">
        {(
          !hasDataFetched ||
          isApiLoading ||
          isSuitesLoading ||
          isEnvironmentsLoading ||
          isTestsLoading ||
          (botLists.length > 0 && !selectedBot) ||
          (suiteLists.length > 0 && !selectedSuite) ||
          (environmentLists.length > 0 && !selectedEnvironment)
        ) ? (
          <>
            <div className="flex flex-col py-6 px-6 gap-2">
              <Skeleton count={1} width={200} height={50} />
              <Skeleton count={1} width={500} height={35} />
            </div>

            <div className="w-full flex flex-col gap-4 px-6 py-6 border-t border-[#f0f0f0] dark:border-[#434447]">
              <Skeleton count={1} width="100%" height={100} borderRadius={8} />
              <Skeleton count={1} width="100%" height={100} borderRadius={8} />
              <Skeleton count={1} width="100%" height={100} borderRadius={8} />
            </div>

            {loaderMessage && loaderMessage !== "" && (
              <div className="fixed inset-0 flex items-center justify-center z-50 bg-black bg-opacity-50">
                <div className="bg-white dark:bg-[#212427] rounded-lg shadow-lg max-w-md w-full">
                  <div className="border-b border-[#f0f0f0] dark:border-[#434447] p-4">
                    <h2 className="text-lg font-semibold">
                      {loaderMessage}
                    </h2>
                  </div>
                  <div className="lottie-wrapper p-4">
                    <Lottie
                      animationData={heroLottie}
                      loop={true}
                      autoplay={true}
                      style={{ width: '100%', height: '100%' }}
                      rendererSettings={{
                        preserveAspectRatio: "xMidYMid slice"
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            {!selectedSuite || !selectedEnvironment ? (
              <>
                <div className="py-7 px-4 border-b-2 border-[#f0f0f0] dark:border-[#434447]"></div>
                <div className="flex flex-col justify-center">
                  <div className="px-6 pb-2">
                    <div className="h-auto w-auto">
                      <Image
                        src="/assets/welcome.svg"
                        alt="Welcome splash"
                        width={1400}
                        height={560}
                        className="rounded-lg"
                        priority={false}
                      />
                    </div>
                    <p className="pb-4">
                      We&apos;re thrilled to have you here. To help you get the most out of
                      your experience, we recommend taking a look at our{" "}
                      <a
                        href="https://docs.bottest.ai/getting-started/quickstart-tutorial"
                        target="_blank"
                        className="text-[#388AEB] underline"
                      >
                        Quickstart Tutorial
                      </a>
                      . Go from square one to running your first Test in just a few
                      minutes.
                    </p>
                  </div>
                  <CustomButton
                    className="mb-6 mx-6"
                    onClick={() =>
                      window.open(
                        "https://docs.bottest.ai/getting-started/quickstart-tutorial",
                        "_blank",
                        "noopener,noreferrer"
                      )
                    }
                    variant="solid"
                    color="blue"
                    isPrimary
                  >
                    Get Started
                  </CustomButton>
                </div>
              </>
            ) : (
              <>
                {testData?.length === 0 ? (
                  <>
                    <div className="py-5 px-4 border-b-2 border-[#f0f0f0]">
                      <h1 className="font-semibold font-poppin text-xl">
                        {`${selectedSuite?.name} - ${selectedEnvironment?.name}`}
                      </h1>
                      <p className="text-black text-md font-poppin">
                        Create a Test and run it to see your results.
                      </p>
                    </div>
                    {(selectedEnvironment as EnvironmentType)?.interaction_type === "phone" ? (
                      <div className="w-full mt-28 flex justify-center items-center flex-col gap-3">
                        <h1 className="font-normal font-poppin text-md text-center max-w-[500px]">
                          Create or Import Tests to get started!
                        </h1>
                        <div className="flex gap-3">
                          <AddTestButton />
                          <CustomButton
                            color="blue"
                            variant="solid"
                            isPrimary
                            onClick={() => setIsGenerateSuiteFromCSVModalOpen(true)}
                          >
                            Import Tests (CSV)
                          </CustomButton>
                        </div>
                      </div>
                    ) : (
                      <div className="w-full mt-28 flex justify-center items-center flex-col gap-3">
                        <h1 className="font-normal font-poppin text-md text-center max-w-[500px]">
                          You have no Tests in this Suite, use the bottest.ai Chrome Extension to record a new Test, or upload using CSV.
                        </h1>
                        <div className="">
                          <AddTestButton />
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {testData && (
                      <>
                        <div className="py-5 px-4 border-b-2 border-[#f0f0f0] dark:border-[#434447] ">
                          {(selectedEnvironment as EnvironmentType)?.status == "Suspended" && (
                            <div className="w-full border border-warning rounded-xl p-2 bg-warningLight mb-4 text-center font-light text-black/80 text-sm">
                              Selected Environment is currently Suspended. You can resume it in the
                              {" "}
                              <a className="text-[#388AEB] hover:underline" href="/app/dashboard" target="_blank">Overview Dashboard</a>
                              .
                            </div>
                          )}
                          <div className="flex justify-between mb-2">
                            <div>
                              <h1 className="font-semibold font-poppin text-xl">
                                {`${selectedSuite?.name} - ${selectedEnvironment?.name}`}
                              </h1>
                            </div>
                            <div className="gap-4 flex mb-2">
                              <AddTestButton />
                              <RunSuiteButton
                                selectedSuite={selectedSuite as SuiteType}
                                selectedEnvironment={selectedEnvironment as EnvironmentType}
                                refreshTestData={refreshTestData}
                                testData={testData}
                                suiteRunData={suiteRunData}
                              />
                            </div>
                          </div>
                          <div className="">
                            {suiteTestRuns?.length > 0 && (
                              suiteRunData[0]?.status !== "Running" ? (
                                <p className="text-black gap-2 font-poppin dark:text-white">
                                  Most recent Suite Run results:{" "}
                                  {generateStatusDisplayWithCommas()}
                                  {" Overall Evaluation pass rate: "}
                                  <span className="text-success font-semibold">
                                    {countFullPassPercent()}%
                                  </span>
                                </p>
                              ) : (
                                <div className="text-black gap-2 font-poppin dark:text-white">
                                  Currently executing {" "}
                                  {suiteRunData[0]?.execution_environment === "cloud" ? (
                                    <span className="text-[#388AEB] font-semibold">
                                      in the Puppeteer Worker
                                    </span>
                                  ) : (
                                    <span className="text-[#388AEB] font-semibold">
                                      from <UserHover user_id={suiteRunData[0]?.created_by} border={false} />&apos;s browser
                                    </span>
                                  )}
                                  {suiteRunData[0]?.initiation_type === "Manual" && (
                                    <span className="">, manually started by{" "} <UserHover user_id={suiteRunData[0]?.created_by} border={false} /></span>
                                  )}
                                  {suiteRunData[0]?.initiation_type === "Scheduled" && (
                                    <span className="">, as a scheduled run</span>
                                  )}
                                  {". ("}
                                  <span className="text-[#388AEB] font-semibold">
                                    {Math.min(parseFloat(suiteRunData[0]?.status_info || "0") * 100, 99).toFixed(0)}%
                                  </span>
                                  {" complete)"}
                                </div>
                              )
                            )}
                          </div>
                        </div>
                        <div className=" py-4 px-4 border-b-2 border-[#f0f0f0] dark:border-[#434447] ">
                          <Grid
                            columns={{ lg: "3fr 1fr", md: "3fr 1fr" }}
                            gap="3"
                            width="auto"
                          >
                            <Box>
                              <div className="text-xs border-[#d9d9d9] border dark:border-[#434447] rounded-lg w-max ">
                                {filterOptions &&
                                  filterOptions?.map((item, i) => (
                                    <button
                                      key={i}
                                      className={`px-3.5 py-1.5 text-black dark:text-white font-light font-poppin border-r border-[#f0f0f0] dark:border-[#434447] ${i === 0 ? "rounded-l-lg" : ""
                                        } ${i === filterOptions.length - 1
                                          ? "border-r-0"
                                          : ""
                                        } ${filters.tab === item.status
                                          ? "bg-[#f5f5f5] text-black dark:bg-[#2A2D30] dark:text-white "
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
                            </Box>
                            <Box>
                              <CustomInput
                                size="2"
                                className={
                                  "dark:bg-transparent rounded-lg text-xs"
                                }
                                value={searchFilter}
                                onChange={(e) => setSearchFilter(e)}
                                type="text"
                                placeholder="Search by Test Name"
                              />
                            </Box>
                          </Grid>
                        </div>

                        {["Ready", "Generating Framework"].includes((selectedSuite as SuiteType)?.status ?? "") ? (
                          <div className="px-5 py-6">
                            {filteredData &&
                              filteredData?.map(
                                (item: TestType) => (
                                  <div className="mb-5" key={item?.id}>
                                    <TestItem
                                      specificTest={item}
                                      suite={selectedSuite}
                                      environment={selectedEnvironment}
                                      refreshTestData={refreshTestData}
                                      setIsEditTestModalOpen={setIsEditTestModalOpen}
                                      setIsTestResultModalOpen={setIsTestResultModalOpen}
                                    />
                                  </div>
                                )
                              )}
                          </div>
                        ) : (
                          <div className="px-5 py-6 flex flex-col gap-4">
                            <div className="bg-primary w-full rounded-md text-center py-2 flex flex-col">
                              <p>
                                {(selectedSuite as SuiteType)?.status === "Generating Variants" && (
                                  "Generating Additional Variants for Tests in Suite..."
                                )}
                                {(selectedSuite as SuiteType)?.status === "Generating Suite" && (
                                  "Generating Suite..."
                                )}
                              </p>
                              <p className="text-sm font-light">
                                Please check back when the Suite is ready. Current progress: {Math.min(parseFloat((selectedSuite as SuiteType)?.status_info || "0") * 100, 99).toFixed(0)}%
                              </p>
                            </div>
                            <Skeleton count={1} height={100} borderRadius={12} />
                            <Skeleton count={1} height={100} borderRadius={12} />
                            <Skeleton count={1} height={100} borderRadius={12} />
                            <Skeleton count={1} height={100} borderRadius={12} />
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </>
        )}
      </div>

      {isOnboardingModalOpen && (
        <OnboardingModal
          isOnboardingModal={isOnboardingModalOpen}
          setIsOnboardingModal={setIsOnboardingModalOpen}
        />
      )}

      {isGenerateSuiteFromCSVModalOpen && (
        <GenerateSuiteFromCSV
          isGenerateSuiteFromCSVModal={isGenerateSuiteFromCSVModalOpen}
          setIsGenerateSuiteFromCSVModal={setIsGenerateSuiteFromCSVModalOpen}
          onSubmit={onSubmitGenerateSuiteFromCSV}
          existingSuite={selectedSuite as SuiteType}
          interactionType={(selectedEnvironment as EnvironmentType)?.interaction_type || "chat"}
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
        isEditVariantModalOpen={isEditVariantModalOpen}
        setIsEditVariantModalOpen={setIsEditVariantModalOpen}
        isEditBaselineModalOpen={isEditBaselineModalOpen}
        setIsEditBaselineModalOpen={setIsEditBaselineModalOpen}
        isEditSuiteSettingsModalOpen={isEditSuiteSettingsModalOpen}
        setIsEditSuiteSettingsModalOpen={setIsEditSuiteSettingsModalOpen}
        isSuiteRunResultModalOpen={false}
        setIsSuiteRunResultModalOpen={() => { }}
      />
    </div>
  );
};

export default TestsPage;
