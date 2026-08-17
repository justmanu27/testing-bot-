"use client";

import { Box, Grid, Table, Dialog } from "@radix-ui/themes";
import React, { useEffect, useState, useContext } from "react";
import Skeleton from "react-loading-skeleton";
import useAnalyticsReport from "../../hooks/useAnalyticsReport";
import dynamicImport from "next/dynamic";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import moment from "moment";
import { ArrowUpNarrowWide, ExternalLink, X, ChevronDown, CircleAlert, Download } from "lucide-react";
import ModalsHandler from "../components/modalsHandler";
import { GlobalStateContext } from "../../globalState";
import { AnalyticsReportType, GlobalStateType } from "../../utils/typesInterface";
import * as Accordion from "@radix-ui/react-accordion";
import CustomButton from "../../elements/button";

const PerformanceDistributionChart = dynamicImport(
  () => import("../components/analyticsCharts/reports/performanceDistributionChart"),
  { ssr: false }
);

const OverViewResultChart = dynamicImport(
  () => import("../components/analyticsCharts/reports/overViewResultChart"),
  { ssr: false }
);

const LanguageComparisonChart = dynamicImport(
  () => import("../components/analyticsCharts/reports/languageComparisonChart"),
  { ssr: false }
);

const AnalyticsReports = () => {
  // Hardcoded user id after multi-tenancy removal
  const userId = "system";
  const { fetchAnalyticsReport, data, loading, error } = useAnalyticsReport();
  const searchParams = useSearchParams();
  const suiteRunID = searchParams && searchParams.get("suite_run_id");

  const {
    setSelectedSuiteRunId,
    setSelectedTestRunId,
    setSelectedVariantRunId,
    setSelectedEvaluationId,
    setSelectedBot,
    setSelectedSuite,
    setSelectedEnvironment,
    setBotLists,
    setSuiteLists,
    setEnvironmentLists,
  } = useContext(GlobalStateContext) as GlobalStateType;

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
    if (!suiteRunID) return;
    fetchAnalyticsReport(suiteRunID as string).then((data: AnalyticsReportType) => {
      if (data) {
        setSelectedBot({ id: data.bot.id, name: data.bot.name });
        setSelectedSuite({ id: data.suite.id, name: data.suite.name });
        setSelectedEnvironment({ id: data.environment.id, name: data.environment.name });
        setBotLists([data.bot]);
        setSuiteLists([data.suite]);
        setEnvironmentLists([data.environment]);
      }
    });
  }, [userId, suiteRunID]);

  return (
    <>
      <div
        className="w-[100%] h-[100%] p-[80px] font-poppin max-w-[1440px] bg-white light"
        style={{
          margin: "0 auto",
        }}
      >
        <div className=" ">
          <div className="flex items-center mb-8">
            <Image
              width={148}
              height={32}
              className="h-10 w-auto"
              src="/assets/Logo.svg"
              alt="bottest.ai Logo"
            />
          </div>

          <div className="">
            {(loading || !data) ? (
              <div className="flex flex-col gap-4 pb-8">
                <Skeleton count={1} height={120} />
                <Skeleton count={1} height={120} />
              </div>
            ) : (
              <div className="flex flex-col gap-8">
                <SuiteRunTopBar
                  isComparison={false}
                  name={data.suite_run_name}
                  description={data.suite_run_description}
                  timestamp={data.suite_run_timestamp}
                  completed_at={data.suite_run_completed_at || data.suite_run_timestamp}
                  status={data.suite_run_status}
                  pass_rate={data.suite_run_pass_rate || 0}
                  environment_name={data.environment.name}
                  environment_url={data.environment.url || ""}
                  suite_run_id={data.suite_run_id}
                  concurrency_limit={data.suite_run_concurrency_limit || 0}
                  setIsSuiteRunResultModal={setIsSuiteRunResultModal}
                  setSelectedSuiteRunId={setSelectedSuiteRunId}
                />
                <SuiteRunTopBar
                  isComparison={true}
                  name={data.comparison_run_name}
                  description={data.comparison_run_description}
                  timestamp={data.comparison_run_timestamp}
                  completed_at={data.comparison_run_completed_at || data.comparison_run_timestamp}
                  status={data.comparison_run_status}
                  pass_rate={data.comparison_run_pass_rate || 0}
                  environment_name={data.environment.name}
                  environment_url={data.environment.url || ""}
                  suite_run_id={data.comparison_run_id}
                  concurrency_limit={data.comparison_run_concurrency_limit || 0}
                  setIsSuiteRunResultModal={setIsSuiteRunResultModal}
                  setSelectedSuiteRunId={setSelectedSuiteRunId}
                />
              </div>
            )}
          </div>

          <OverviewOfResultsSection
            data={data}
            loading={loading}
          />

          <FailuresSection
            data={data}
            loading={loading}
            setSelectedTestRunId={setSelectedTestRunId}
            setIsTestResultModalOpen={setIsTestResultModalOpen}
            setSelectedEvaluationId={setSelectedEvaluationId}
            setSelectedVariantRunId={setSelectedVariantRunId}
          />

          <ImprovementsSection
            data={data}
            loading={loading}
            setSelectedTestRunId={setSelectedTestRunId}
            setIsTestResultModalOpen={setIsTestResultModalOpen}
          />

          <LanguageSection
            data={data}
            loading={loading}
          />

          <PerformanceSection
            data={data}
            loading={loading}
            setSelectedTestRunId={setSelectedTestRunId}
            setIsTestResultModalOpen={setIsTestResultModalOpen}
            setSelectedEvaluationId={setSelectedEvaluationId}
            setSelectedVariantRunId={setSelectedVariantRunId}
          />

          <ErrorsSection
            data={data}
            loading={loading}
            setSelectedEvaluationId={setSelectedEvaluationId}
            setSelectedVariantRunId={setSelectedVariantRunId}
            setSelectedTestRunId={setSelectedTestRunId}
            setIsTestResultModalOpen={setIsTestResultModalOpen}
          />

        </div>
      </div >
      {error && error === "NOT_FOUND" && (
        <Dialog.Root open={error === "NOT_FOUND"}>
          <Dialog.Content maxWidth={"480px"} aria-describedby={undefined}>
            <Dialog.Title>
              <div className="border-b border-[#f5f5f5] h-[56px] flex items-center px-5 ">
                <p className=" text-black text-base font-semibold">
                  Suite Run or Comparison Suite Run Not Found
                </p>
              </div>
            </Dialog.Title>

            <div className="p-4 m-4 border border-danger bg-dangerLight rounded-lg">
              <div className="flex gap-2 items-center mb-4">
                <div className="bg-[#E1654A] p-1.5 rounded-full flex items-center justify-center ">
                  <X color="#ffffff" size={14} />
                </div>
                <p className="font-semibold">
                  Error
                </p>
              </div>
              <p className="text-black font-normal text-sm ">
                We could not find the requested Suite Run or Comparison Suite Run.
                <br />
                <br />
                Please double check to make sure the Suite Run or Comparison Suite Run still exists.
                <br />
                <br />
                If this problem persists, please contact support for help.
              </p>
            </div>
          </Dialog.Content>
        </Dialog.Root>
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
    </>
  );
};

const SuiteRunTopBar = ({
  isComparison,
  name,
  description,
  timestamp,
  completed_at,
  status,
  pass_rate,
  environment_name,
  environment_url,
  suite_run_id,
  concurrency_limit,
  setIsSuiteRunResultModal,
  setSelectedSuiteRunId,
}: {
  isComparison: boolean,
  name: string,
  description?: string,
  timestamp: string,
  completed_at: string,
  status: string,
  pass_rate: number,
  environment_name: string,
  environment_url: string,
  suite_run_id: string,
  concurrency_limit: number,
  setIsSuiteRunResultModal: (isSuiteRunResultModal: boolean) => void,
  setSelectedSuiteRunId: (selectedSuiteRunId: string) => void,
}) => {
  return (
    <div className="border rounded-xl px-8 pb-8 pt-6 flex flex-col border-tableCellBorder">
      <span className="text-sm text-black/60">
        {isComparison ? "Comparison Suite Run: " : "Suite Run: "}
      </span>
      <div className="flex flex">
        <div className="flex w-full flex-col">
          <h1 className="text-xl 2xl:text-2xl whitespace-nowrap font-bold mb-4">
            {name}
          </h1>
          <div className="text-sm text-black/60 mt-2">
            {"Executed on "}
            <span className="font-semibold">
              {moment.utc(timestamp).local().format("MMM DD, YYYY")}
            </span>
            {" at "}
            <span className="font-semibold">
              {moment.utc(timestamp).local().format("h:mm A")}
            </span>
            {" and completed at "}
            <span className="font-semibold">
              {moment.utc(completed_at).local().format("h:mm A")}
            </span>
            {" (took "}
            <span className="font-semibold">
              {moment.duration(moment(completed_at).diff(moment(timestamp))).humanize()}
            </span>
            {" to finish)."}
          </div>
          <div className="mt-2 text-black/60 text-sm">
            {"Environment: "}
            <span className="font-semibold">
              {environment_name}
            </span>
            {" ("}
            <a href={environment_url} target="_blank" className="text-[#388AEB] hover:underline cursor-pointer">
              {environment_url}
            </a>
            {")"}
          </div>
          {description && (
            <div className="mt-4 text-black/60">
              <p className="text-xs mb-1 ml-1">
                Notes:
              </p>
              <div className="text-xs border border-tableCellBorder rounded-md p-2">
                {description}
              </div>
            </div>
          )}
        </div>
        <div className="flex flex-col">
          <div className="ml-auto flex gap-4 text-sm font-semibold text-black h-min whitespace-nowrap">
            {status == "Pass" && (
              <div className="bg-successLight border border-success px-2 py-1 rounded-lg">
                {status}
              </div>
            )}
            {(status == "Error" || status == "Fail") && (
              <div className="bg-dangerLight border border-danger px-2 py-1 rounded-lg">
                {status}
              </div>
            )}
            {status == "Mixed" && (
              <div className="bg-warningLight border border-warning px-2 py-1 rounded-lg">
                {status} ({Math.round((pass_rate || 0) * 100)}% pass rate)
              </div>
            )}
            {status == "Stopped" && (
              <div className="bg-[#f0f0f0] border border-black/60 px-2 py-1 rounded-lg">
                {status}
              </div>
            )}
            <button
              className="border rounded-lg px-2 py-1 border-black/60 bg-[#f0f0f0] hover:bg-black/10 transition-all duration-200 hover:border-black hover:shadow-md cursor-pointer"
              onClick={() => {
                setSelectedSuiteRunId(suite_run_id);
                setIsSuiteRunResultModal(true);
              }}
            >
              View Suite Run
            </button>
          </div>
          {concurrency_limit ? (
            <div className="whitespace-nowrap mt-auto flex flex-row gap-1 items-center text-black/80 dark:text-white/80 w-min ml-auto">
              <ArrowUpNarrowWide size={14} />
              <p className="text-sm">
                {"Executed at concurrency of "}
                {concurrency_limit}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}

const OverviewOfResultsSection = ({ data, loading }: { data: AnalyticsReportType | undefined, loading: boolean }) => {
  const [highlightTests, sethighlightTests] = useState<number | null>(null);
  const [highlightEvaluation, setHighlightEvaluation] = useState<number | null>(null);

  return (
    <div className="my-20">
      <div className="bg-primary h-[78px] flex items-center  ps-4 rounded ">
        <h1 className="text-secondary font-poppin font-bold text-3xl ">
          Overview of Results
        </h1>
      </div>
      {(loading || !data) ? (
        <div className="pt-4 flex flex-col">
          <Skeleton count={1} width={600} height={30} />
          <Skeleton count={1} width={600} height={30} />
        </div>
      ) : (
        <div className="pt-6">
          <ul className="list-disc ps-6">
            <li className="text-[16px] text-black font-normal leading-6 font-poppin">
              A total of {data?.overview?.total_test_count} Tests,{" "}
              {data?.overview?.total_variant_count} Variants, and{" "}
              {data?.overview?.total_evaluation_count} Evaluations were
              included in this Suite run.
            </li>
            <li className="text-[16px] text-black font-normal leading-6 font-poppin">
              <span className="text-success">
                {((data?.overview?.test_pass_rate ?? 0) * 100).toFixed(0)}% of Tests
                passed
              </span>,
              {((data?.overview?.delta_test_pass_rate ?? 0) < 0 ? (
                <span className="text-danger">
                  {" "}
                  down {Math.abs((data?.overview?.delta_test_pass_rate ?? 0) * 100).toFixed(0)}%
                </span>
              ) : (
                <span className="text-success">
                  {" "}
                  up {((data?.overview?.delta_test_pass_rate ?? 0) * 100).toFixed(0)}%
                </span>
              ))}{" "}
              from the{" "}
              <span className="text-secondary">
                Comparison Suite Run.
              </span>
            </li>
          </ul>
        </div>)}

      <div className=" pt-6">
        <Grid columns={{ initial: "1", md: "2" }} gap="7" width="auto">
          <Box className="border rounded-2xl border-borderLightgrey">
            <h1 className="h-[68px] flex items-center ps-6 border-b border-borderLightgrey text-[20px] font-poppins font-semibold text-black">
              Suite Run Tests
            </h1>
            <div className="px-4 flex justify-center items-center">
              {(loading || !data) ? (
                <div className="p-4">
                  <Skeleton count={1} width={350} height={350} circle />
                </div>
              ) : (
                data && (
                  <OverViewResultChart
                    list={data?.overview?.test_status_counts
                      .map((value, index) => ({ value, label: data?.overview?.run_statuses[index] }))
                      .filter(item => item.value !== 0)
                      .map(item => item.value)
                    }
                    labelData={data?.overview?.test_status_counts
                      .map((value, index) => ({ value, label: data?.overview?.run_statuses[index] }))
                      .filter(item => item.value !== 0)
                      .map(item => item.label)
                    }
                    name="Tests"
                    id="test-chart"
                    onHover={(index) => sethighlightTests(index)}
                    highlightIndex={highlightTests}
                  />
                )
              )}
            </div>
          </Box>
          <Box className="border rounded-2xl border-borderLightgrey">
            <h1 className="h-[68px] flex items-center ps-6 border-b border-borderLightgrey text-[20px] font-poppins font-semibold text-black">
              Comparison Suite Run Tests
            </h1>
            <div className="px-4 flex justify-center items-center">
              {(loading || !data) ? (
                <div className="p-4">
                  <Skeleton count={1} width={350} height={350} circle />
                </div>
              ) : (
                <OverViewResultChart
                  list={data?.overview?.comparison_test_status_counts
                    .map((value, index) => ({ value, label: data?.overview?.run_statuses[index] }))
                    .filter(item => item.value !== 0)
                    .map(item => item.value)
                  }
                  labelData={data?.overview?.comparison_test_status_counts
                    .map((value, index) => ({ value, label: data?.overview?.run_statuses[index] }))
                    .filter(item => item.value !== 0)
                    .map(item => item.label)
                  }
                  name="Tests"
                  id="test-chart"
                  onHover={(index) => sethighlightTests(index)}
                  highlightIndex={highlightTests}
                />
              )}
            </div>
          </Box>
        </Grid>

        {(loading || !data) ? (
          <div className="py-4 flex flex-col mt-16">
            <Skeleton count={1} width={600} height={30} />
            <Skeleton count={1} width={600} height={30} />
          </div>
        ) : (
          <div className="pt-14 pb-8">
            <ul className="list-disc ps-6">
              <li className="text-[16px] text-black font-normal leading-6 font-poppin">
                Out of the {data?.overview?.total_evaluation_count} Evaluations performed,{" "}
                <span className="text-success">
                  {((data?.overview?.evaluation_pass_rate ?? 0) * 100).toFixed(0)}% of Evaluations
                  passed
                </span>, which is
                {((data?.overview?.delta_evaluation_pass_rate ?? 0) < 0 ? (
                  <span className="text-danger">
                    {" "}
                    down {Math.abs((data?.overview?.delta_evaluation_pass_rate ?? 0) * 100).toFixed(0)}%
                  </span>
                ) : (
                  <span className="text-success">
                    {" "}
                    up {((data?.overview?.delta_evaluation_pass_rate ?? 0) * 100).toFixed(0)}%
                  </span>
                ))}{" "}
                from the{" "}
                <span className="text-secondary">
                  Comparison Suite Run
                </span>.
              </li>
            </ul>
          </div>
        )}
        <Grid columns={{ initial: "1", md: "2" }} gap="7" width="auto">
          <Box className="border rounded-2xl border-borderLightgrey">
            <h1 className="h-[68px] flex items-center ps-6 border-b border-borderLightgrey text-[20px] font-poppins font-semibold text-black">
              Suite Run Evaluations
            </h1>
            <div className="px-4 flex justify-center items-center">
              {(loading || !data) ? (
                <div className="p-4">
                  <Skeleton count={1} width={350} height={350} circle />
                </div>
              ) : (
                <OverViewResultChart
                  list={data?.overview?.evaluation_status_counts
                    .map((value, index) => ({ value, label: data?.overview?.run_statuses[index] }))
                    .filter(item => item.value !== 0)
                    .map(item => item.value)
                  }
                  labelData={data?.overview?.evaluation_status_counts
                    .map((value, index) => ({ value, label: data?.overview?.run_statuses[index] }))
                    .filter(item => item.value !== 0)
                    .map(item => item.label)
                  }
                  name="Evaluations"
                  id="synced-charts"
                  onHover={(index) => setHighlightEvaluation(index)}
                  highlightIndex={highlightEvaluation}
                />
              )}
            </div>
          </Box>
          <Box className="border rounded-2xl border-borderLightgrey">
            <h1 className="h-[68px] flex items-center ps-6 border-b border-borderLightgrey text-[20px] font-poppins font-semibold text-black">
              Comparison Suite Run Evaluations
            </h1>
            <div className="px-4 flex justify-center items-center">
              {(loading || !data) ? (
                <div className="p-4">

                  <Skeleton count={1} width={350} height={350} circle />
                </div>
              ) : (
                <OverViewResultChart
                  list={data?.overview?.comparison_evaluation_status_counts
                    .map((value, index) => ({ value, label: data?.overview?.run_statuses[index] }))
                    .filter(item => item.value !== 0)
                    .map(item => item.value)
                  }
                  labelData={data?.overview?.comparison_evaluation_status_counts
                    .map((value, index) => ({ value, label: data?.overview?.run_statuses[index] }))
                    .filter(item => item.value !== 0)
                    .map(item => item.label)
                  }
                  name="Evaluations"
                  id="synced-charts"
                  onHover={(index) => setHighlightEvaluation(index)}
                  highlightIndex={highlightEvaluation}
                />
              )}
            </div>
          </Box>
        </Grid>
      </div>
    </div>
  )
}

const LanguageSection = ({ data, loading }: { data: AnalyticsReportType | undefined, loading: boolean }) => {
  return (
    <div className="my-20">
      {(loading || !data) ? (
        <div className="flex flex-col">
          <Skeleton count={1} height={400} width="100%" />
        </div>
      ) : (data.overview.languages.length < 2 ? null : (
        <div>
          <div className="bg-primary h-[78px] ps-4 flex items-center rounded mb-5">
            <h1 className="text-secondary font-poppin font-bold text-[30px]">
              Language Pass Rate
            </h1>
          </div>
          <Box className="border rounded-2xl border-borderLightgrey">
            <div className="px-4 flex justify-center items-center">
              <LanguageComparisonChart
                languages={data?.overview?.languages}
                pass_rates={data?.overview?.language_pass_rates}
                comparison_pass_rates={data?.overview?.comparison_language_pass_rates}
              />
            </div>
          </Box>
        </div>
      ))}
    </div>
  )
}

const ImprovementsSection = ({
  data,
  loading,
  setSelectedTestRunId,
  setIsTestResultModalOpen
}: {
  data: AnalyticsReportType | undefined,
  loading: boolean,
  setSelectedTestRunId: (testRunId: string) => void,
  setIsTestResultModalOpen: (isTestResultModalOpen: boolean) => void
}) => {
  return (
    <div className="flex flex-col gap-20 my-20">
      {(data?.improvements?.test_improvements?.length || 0) > 0 && (
        <div className="">
          <div className="bg-primary h-[78px] ps-4 flex items-center  rounded">
            <h1 className="text-secondary font-poppin font-bold text-[30px]">
              Increased Pass Rate
            </h1>
          </div>
          {(loading || !data) ? (
            <div className="pt-4 flex flex-col">
              <Skeleton count={1} width={600} height={30} />
              <Skeleton count={1} width={600} height={30} />
            </div>
          ) : (
            <div className="pt-6">
              <ul className="list-disc ps-6">
                <li className="text-[16px] text-black font-normal leading-6 font-poppin">
                  The following Test Runs saw a
                  <span className="text-success"> higher Evaluation pass rate </span>
                  as compared to the{" "}
                  <span className="text-secondary">
                    Comparison Suite Run
                  </span>.
                </li>
              </ul>
            </div>
          )}
          <div className="pt-8">
            <Table.Root
              variant="surface"
              size={"2"}
            >
              <Table.Header
                style={{
                  backgroundColor: "#fdfcfa",
                }}
              >
                <Table.Row>
                  <Table.ColumnHeaderCell
                    style={{ width: "420px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold "
                  >
                    Test Run
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "100px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold "
                  >
                    Pass Rate
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "100px" }}
                    className="text-sm font-semibold "
                  >
                    Comparison Pass Rate
                  </Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>

              {(loading || !data) ? (
                <Table.Body>
                  {Array(2)
                    ?.fill(2)
                    .map((_, i) => (
                      <Table.Row key={i} className="align-middle">
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={200} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={200} height={30} />
                        </Table.Cell>
                        <Table.Cell className=" ">
                          <Skeleton count={1} width={200} height={30} />
                        </Table.Cell>
                      </Table.Row>

                    ))}
                </Table.Body>
              ) : (
                <Table.Body>
                  {data?.improvements?.test_improvements?.map((item, i) => (
                    <Table.Row key={i} className="align-middle">
                      <Table.Cell className="border-r border-tableCellBorder ">
                        {item?.test_name}
                      </Table.Cell>
                      <Table.Cell className="border-r border-tableCellBorder">
                        <div className="flex items-center justify-between">
                          <p>
                            {(item.pass_rate * 100).toFixed(0)}%
                          </p>
                          <button
                            className="text-black/80 hover:text-black border-black/50 hover:underline transition-all duration-200"
                            onClick={() => {
                              setSelectedTestRunId(item?.test_run_id);
                              setIsTestResultModalOpen(true);
                            }}
                          >
                            <ExternalLink size={16} />
                          </button>
                        </div>
                      </Table.Cell>
                      <Table.Cell className="">
                        <div className="flex items-center justify-between">
                          <p>
                            {(item.comparison_pass_rate * 100).toFixed(0)}%
                          </p>
                          <button
                            className="text-black/80 hover:text-black border-black/50 hover:underline transition-all duration-200"
                            onClick={() => {
                              setSelectedTestRunId(item?.comparison_test_run_id);
                              setIsTestResultModalOpen(true);
                            }}
                          >
                            <ExternalLink size={16} />
                          </button>
                        </div>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              )}
            </Table.Root>
          </div>
        </div>
      )}
      {(data?.improvements?.test_regressions?.length || 0) > 0 && (
        <div className="">
          <div className="bg-primary h-[78px] ps-4 flex items-center  rounded">
            <h1 className="text-secondary font-poppin font-bold text-[30px]">
              Reduced Pass Rate
            </h1>
          </div>
          {(loading || !data) ? (
            <div className="pt-4 flex flex-col">
              <Skeleton count={1} width={600} height={30} />
              <Skeleton count={1} width={600} height={30} />
            </div>
          ) : (
            <div className="pt-6">
              <ul className="list-disc ps-6">
                <li className="text-[16px] text-black font-normal leading-6 font-poppin">
                  The following Test Runs saw a
                  <span className="text-danger"> lower Evaluation pass rate </span>
                  as compared to the{" "}
                  <span className="text-secondary">
                    Comparison Suite Run
                  </span>.
                </li>
              </ul>
            </div>
          )}
          <div className="pt-8">
            <Table.Root
              variant="surface"
              size={"2"}
            >
              <Table.Header
                style={{
                  backgroundColor: "#fdfcfa",
                }}
              >
                <Table.Row>
                  <Table.ColumnHeaderCell
                    style={{ width: "420px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold "
                  >
                    Test Run
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "100px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold "
                  >
                    Pass Rate
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "100px" }}
                    className="text-sm font-semibold "
                  >
                    Comparison Pass Rate
                  </Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>

              {(loading || !data) ? (
                <Table.Body>
                  {Array(2)
                    ?.fill(2)
                    .map((_, i) => (
                      <Table.Row key={i} className="align-middle">
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={200} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={200} height={30} />
                        </Table.Cell>
                        <Table.Cell className=" ">
                          <Skeleton count={1} width={200} height={30} />
                        </Table.Cell>
                      </Table.Row>

                    ))}
                </Table.Body>
              ) : (
                <Table.Body>
                  {data?.improvements?.test_regressions?.map((item, i) => (
                    <Table.Row key={i} className="align-middle">
                      <Table.Cell className="border-r border-tableCellBorder ">
                        {item?.test_name}
                      </Table.Cell>
                      <Table.Cell className="border-r border-tableCellBorder">
                        <div className="flex items-center justify-between">
                          <p>
                            {(item.pass_rate * 100).toFixed(0)}%
                          </p>
                          <button
                            className="text-black/80 hover:text-black border-black/50 hover:underline transition-all duration-200"
                            onClick={() => {
                              setSelectedTestRunId(item?.test_run_id);
                              setIsTestResultModalOpen(true);
                            }}
                          >
                            <ExternalLink size={16} />
                          </button>
                        </div>
                      </Table.Cell>
                      <Table.Cell className="">
                        <div className="flex items-center justify-between">
                          <p>
                            {(item.comparison_pass_rate * 100).toFixed(0)}%
                          </p>
                          <button
                            className="text-black/80 hover:text-black border-black/50 hover:underline transition-all duration-200"
                            onClick={() => {
                              setSelectedTestRunId(item?.comparison_test_run_id);
                              setIsTestResultModalOpen(true);
                            }}
                          >
                            <ExternalLink size={16} />
                          </button>
                        </div>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              )}
            </Table.Root>
          </div>
        </div>
      )}
    </div>
  )
}

const FailuresSection = ({
  data,
  loading,
  setSelectedTestRunId,
  setIsTestResultModalOpen,
  setSelectedEvaluationId,
  setSelectedVariantRunId
}: {
  data: AnalyticsReportType | undefined,
  loading: boolean,
  setSelectedTestRunId: (testRunId: string) => void,
  setIsTestResultModalOpen: (isTestResultModalOpen: boolean) => void,
  setSelectedEvaluationId: (evaluationId: string) => void,
  setSelectedVariantRunId: (variantRunId: string) => void
}) => {

  const { fetchAnalyticsReportFailureCategoriesCSV } = useAnalyticsReport();

  const handleDownloadFailureDetailsAsCSV = async () => {
    if (!data?.suite_run_id) return;

    const response = await fetchAnalyticsReportFailureCategoriesCSV(data?.suite_run_id);

    // Create a blob from the CSV data
    const blob = new Blob([response], { type: 'text/csv' });

    // Create a URL for the blob
    const url = window.URL.createObjectURL(blob);

    // Create a temporary anchor element to trigger download
    const a = document.createElement('a');
    a.href = url;

    // Try to get filename from response if it's a Response object with headers
    let filename = 'failures.csv';
    if (response.headers && response.headers.get) {
      const contentDisposition = response.headers.get('Content-Disposition');
      if (contentDisposition) {
        const filenameMatch = /filename=([^;]+)/.exec(contentDisposition);
        if (filenameMatch && filenameMatch[1]) {
          filename = filenameMatch[1].trim();
        }
      }
    } else {
      filename = `${data?.suite_run_id}_failures.csv`;
    }

    a.download = filename;
    document.body.appendChild(a);
    a.click();

    // Clean up
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }

  return (
    <div className="my-20">
      {(data?.failures?.test_failures?.length || 0) > 0 && (
        <div className="">
          <div className="bg-primary h-[78px] flex items-center ps-4 rounded justify-between">
            <h1 className="text-secondary font-poppin font-bold text-[30px]">
              Evaluation Failure Details
            </h1>
            <CustomButton
              color="gray"
              variant="outline"
              className="mr-4"
              svgIcon={<Download size={16} />}
              onClick={handleDownloadFailureDetailsAsCSV}
            >
              Export Failures as CSV
            </CustomButton>
          </div>

          {(loading || !data) ? (
            <div className="pt-8 flex flex-col w-full gap-2">
              <Skeleton count={1} height={80} />
              <Skeleton count={1} height={80} />
              <Skeleton count={1} height={80} />
            </div>
          ) : (
            <div className="pt-8">
              {data?.suite_run_failure_categories && data?.suite_run_failure_categories?.length > 0 ? (
                <div className="flex flex-col gap-8">
                  {data.suite_run_failure_categories.map((item, i) => (
                    <div key={i} className="">
                      <h1 className="text-[20px] text-secondary font-semibold py-2 px-4 bg-primary w-min whitespace-nowrap rounded-md">
                        {item.name}
                      </h1>
                      <p className="text-[16px] pt-4 pb-6">
                        {item.description}
                      </p>

                      <Accordion.Root
                        className=""
                        type="multiple"
                        defaultValue={[]}
                      >
                        <Accordion.Item
                          value={item.name}
                          className="w-full border border-[#d0d0d0] rounded-lg"
                        >
                          <Accordion.Trigger className="w-full group py-3 px-4">
                            <div className="flex flex-row justify-between w-full items-center">
                              <div className="flex items-center">
                                <ChevronDown
                                  size={16}
                                  className="mr-2 opacity-50 group-hover:opacity-100 transition-all duration-300 group-data-[state=open]:rotate-180"
                                />
                                <span className="font-semibold">Failure Details</span>
                                <span className="text-[#9e9fa0] font-normal text-sm ml-2">
                                  ({item.evaluations.length} Evaluation{item.evaluations.length > 1 ? "s" : ""})
                                </span>
                              </div>
                            </div>
                          </Accordion.Trigger>
                          <Accordion.Content
                            className="AccordionContent border-t border-[#d0d0d0] px-4 bg-[#FDFCFA] dark:bg-[#212427]"
                          >
                            <div className="py-4">
                              <Table.Root
                                variant="surface"
                                size={"2"}
                              >
                                <Table.Header
                                  style={{
                                    backgroundColor: "#fdfcfa",
                                  }}
                                >
                                  <Table.Row>
                                    <Table.ColumnHeaderCell
                                      style={{ width: "150px" }}
                                      className="border-r border-tableCellBorder text-sm font-semibold no-wrap"
                                    >
                                      Timestamp
                                    </Table.ColumnHeaderCell>
                                    <Table.ColumnHeaderCell
                                      style={{ width: "400px" }}
                                      className="border-r border-tableCellBorder text-sm font-semibold no-wrap"
                                    >
                                      Test Run
                                    </Table.ColumnHeaderCell>
                                    <Table.ColumnHeaderCell
                                      style={{ width: "150px" }}
                                      className="border-r border-tableCellBorder text-sm font-semibold no-wrap"
                                    >
                                      Language
                                    </Table.ColumnHeaderCell>
                                    <Table.ColumnHeaderCell
                                      className="border-r border-tableCellBorder text-sm font-semibold "
                                    >
                                      Failure Summary
                                    </Table.ColumnHeaderCell>
                                    <Table.ColumnHeaderCell
                                      style={{ width: "50px" }}
                                      className="text-sm font-semibold "
                                    >
                                    </Table.ColumnHeaderCell>
                                  </Table.Row>
                                </Table.Header>
                                <Table.Body>
                                  {[...item.evaluations].sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()).map((evaluation, i) => (
                                    <Table.Row key={i} className="align-middle">
                                      <Table.Cell className="border-r border-tableCellBorder ">
                                        {evaluation?.timestamp ? moment.utc(evaluation.timestamp).local().format("MMM DD, h:mm A") : ''}
                                      </Table.Cell>
                                      <Table.Cell className="border-r border-tableCellBorder ">
                                        {evaluation?.test_name}
                                      </Table.Cell>
                                      <Table.Cell className="border-r border-tableCellBorder ">
                                        {evaluation?.variant_language}
                                      </Table.Cell>
                                      <Table.Cell className="border-r border-tableCellBorder ">
                                        {evaluation?.failure_summary}
                                      </Table.Cell>
                                      <Table.Cell className=" ">
                                        <button
                                          className="text-black/80 hover:text-black border-black/50 hover:underline transition-all duration-200"
                                          onClick={() => {
                                            setSelectedEvaluationId(evaluation?.id);
                                            setSelectedVariantRunId(evaluation?.variant_run_id);
                                            setSelectedTestRunId(evaluation?.test_run_id);
                                            setIsTestResultModalOpen(true);
                                          }}
                                        >
                                          <ExternalLink size={16} />
                                        </button>
                                      </Table.Cell>
                                    </Table.Row>
                                  ))}
                                </Table.Body>
                              </Table.Root>
                            </div>
                          </Accordion.Content>
                        </Accordion.Item>
                      </Accordion.Root>
                    </div>
                  ))}
                </div>
              ) : (data?.failures?.test_failures?.length > 0 ? (
                <div className="flex flex-col">
                  <div className="border rounded-lg p-4 border-danger bg-dangerLight flex items-center gap-2 mb-4">
                    <CircleAlert size={16} />
                    <p className="text-sm">
                      There was an issue generating your failure details summary. Please try again later or contact support@bottest.ai for assistance.
                    </p>
                  </div>
                  <Table.Root
                    variant="surface"
                    size={"2"}
                  >
                    <Table.Header
                      style={{
                        backgroundColor: "#fdfcfa",
                      }}
                    >
                      <Table.Row>
                        <Table.ColumnHeaderCell
                          style={{ width: "250px" }}
                          className="border-r border-tableCellBorder text-sm font-semibold "
                        >
                          Test
                        </Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell
                          style={{ width: "100px" }}
                          className="border-r border-tableCellBorder text-sm font-semibold "
                        >
                          Pass Rate
                        </Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell
                          style={{ width: "550px" }}
                          className="border-r border-tableCellBorder text-sm font-semibold "
                        >
                          Failure Summary
                        </Table.ColumnHeaderCell>
                        <Table.ColumnHeaderCell
                          style={{ width: "50px" }}
                          className="text-sm font-semibold "
                        >
                        </Table.ColumnHeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {data?.failures?.test_failures.map((item, i) => (
                        <Table.Row key={i} className="align-middle">
                          <Table.Cell className="border-r border-tableCellBorder ">
                            {item?.test_name}
                          </Table.Cell>
                          <Table.Cell className="border-r border-tableCellBorder ">
                            {(item?.pass_rate * 100).toFixed(0)}%
                          </Table.Cell>
                          <Table.Cell className="border-r border-tableCellBorder ">
                            {item?.failure_summary}
                          </Table.Cell>
                          <Table.Cell className=" ">
                            <button
                              className="text-black/80 hover:text-black border-black/50 hover:underline transition-all duration-200"
                              onClick={() => {
                                setSelectedTestRunId(item?.test_run_id);
                                setIsTestResultModalOpen(true);
                              }}
                            >
                              <ExternalLink size={16} />
                            </button>
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table.Root>
                </div>
              ) : null)}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

const PerformanceSection = ({
  data,
  loading,
  setSelectedTestRunId,
  setIsTestResultModalOpen,
  setSelectedEvaluationId,
  setSelectedVariantRunId
}: {
  data: AnalyticsReportType | undefined,
  loading: boolean,
  setSelectedTestRunId: (testRunId: string) => void,
  setIsTestResultModalOpen: (isTestResultModalOpen: boolean) => void,
  setSelectedEvaluationId: (evaluationId: string) => void,
  setSelectedVariantRunId: (variantRunId: string) => void
}) => {
  return (
    <div className="my-20">
      <div className="bg-primary h-[78px] flex items-center ps-4 rounded">
        <h1 className="text-secondary font-poppin font-bold text-[30px]">
          Performance
        </h1>
      </div>
      {(loading || !data) ? (
        <div className="pt-4 flex flex-col">
          <Skeleton count={1} width={600} height={30} />
          <Skeleton count={1} width={600} height={30} />
        </div>
      ) : (
        <div className="pt-6">
          <ul className="list-disc ps-6">
            <li className="text-[16px] text-black font-normal leading-6 font-poppin">
              The average response time for your chatbot was{" "}
              {data?.performance?.average_run_time.toFixed(1)}
              {" "}seconds, which is
              {((data?.performance?.improvement_rate ?? 0) < 0 ? (
                <span className="text-danger">
                  {" "}
                  {Math.abs((data?.performance?.improvement_rate ?? 0) * 100).toFixed(0)}% slower
                </span>
              ) : (
                <span className="text-success">
                  {" "}
                  {((data?.performance?.improvement_rate ?? 0) * 100).toFixed(0)}% faster
                </span>
              ))} as compared to the{" "}
              <span className="text-secondary">
                Comparison Suite Run
              </span>.
            </li>
          </ul>
        </div>
      )}


      <div className=" mt-6 mb-10">
        <Grid columns={{ initial: "1", md: "2" }} gap="7" width="auto">
          <Box className="border rounded-2xl border-borderLightgrey">
            <h1 className="h-[68px] flex items-center ps-6 border-b border-borderLightgrey text-[20px] font-poppins font-semibold text-black">
              Suite Run Execution Times
            </h1>
            <div className="px-4 flex justify-center items-center h-[84%]">
              {(loading || !data) ? (
                <div className="p-4">
                  <Skeleton count={1} width={400} height={400} />
                </div>
              ) : (
                data && (
                  <PerformanceDistributionChart
                    categories={data?.performance?.buckets}
                    list={data?.performance?.values}
                  />
                )
              )}
            </div>
          </Box>
          <Box className="border rounded-2xl border-borderLightgrey">
            <h1 className="h-[68px] flex items-center ps-6 border-b border-borderLightgrey text-[20px] font-poppins font-semibold text-black">
              Comparison Suite Run Execution Times
            </h1>
            <div className="px-4 flex justify-center items-center h-[84%]">
              {(loading || !data) ? (
                <div className="p-4">
                  <Skeleton count={1} width={400} height={400} />
                </div>
              ) : (
                data && (
                  <PerformanceDistributionChart
                    categories={data?.performance?.buckets || []}
                    list={data?.performance?.comparison_values || []}
                  />
                )
              )}
            </div>
          </Box>
        </Grid>
      </div>
      {(data?.performance?.test_performances?.length || 0) > 0 && data?.performance?.threshold_percent && data?.performance?.threshold_seconds && (
        <div>
          <div className="pt-6">
            <ul className="list-disc ps-6">
              <li className="text-[16px] text-black font-normal leading-6 font-poppin">
                The following Test Runs had an average response time that was{" "}
                <span className="text-danger">
                  {`>${data?.performance?.threshold_percent * 100}% slower`}
                </span>{" "}
                compared to their execution in the{" "}
                <span className="text-secondary"> Comparison Suite Run </span>
                (while also taking{" "}
                <span className="text-danger">
                  {`${data?.performance?.threshold_seconds}+ seconds`}
                </span>).
              </li>
            </ul>
          </div>
          <div className="pt-8">
            <Table.Root
              variant="surface"
              size={"2"}
            >
              <Table.Header
                style={{
                  backgroundColor: "#fdfcfa",
                }}
              >
                <Table.Row>
                  <Table.ColumnHeaderCell
                    style={{ width: "200px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold  no-wrap"
                  >
                    Test Run
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "100px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold  no-wrap"
                  >
                    Average Time
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "100px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold  "
                  >
                    Comparison Time
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "100px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold "
                  >
                    % Slower
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "100px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold "
                  >
                    Min Time
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "100px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold "
                  >
                    Max Time
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "50px" }}
                    className="text-sm font-semibold "
                  >
                  </Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>
              {(loading || !data) ? (
                <Table.Body>
                  {Array(3)
                    ?.fill(3)
                    .map((item, i) => (
                      <Table.Row key={i} className="align-middle">
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={100} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={100} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={100} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={100} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={100} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={100} height={30} />
                        </Table.Cell>
                        <Table.Cell className=" border-tableCellBorder ">
                          <Skeleton count={1} width={50} height={30} />
                        </Table.Cell>
                      </Table.Row>
                    ))}
                </Table.Body>
              ) : (
                <Table.Body>
                  {data?.performance?.test_performances?.map((item, i) => (
                    <Table.Row key={i} className="align-middle">
                      <Table.Cell className="border-r border-tableCellBorder ">
                        {item?.test_name}
                      </Table.Cell>

                      <Table.Cell className="border-r border-tableCellBorder ">
                        {item?.average_run_time?.toFixed(0)} secs
                      </Table.Cell>
                      <Table.Cell className="border-r border-tableCellBorder ">
                        {item?.comparison_average_run_time?.toFixed(0)} secs
                      </Table.Cell>
                      <Table.Cell className="border-r border-tableCellBorder ">
                        {(item?.percent_slower * 100).toFixed(0)}%
                      </Table.Cell>
                      <Table.Cell className="border-r border-tableCellBorder ">
                        {item?.min_run_time?.toFixed(0)} secs
                      </Table.Cell>
                      <Table.Cell className="border-r border-tableCellBorder ">
                        {item?.max_run_time?.toFixed(0)} secs
                      </Table.Cell>
                      <Table.Cell className="">
                        <button
                          className="text-black/80 hover:text-black border-black/50 hover:underline transition-all duration-200"
                          onClick={() => {
                            setSelectedTestRunId(item?.test_run_id);
                            setIsTestResultModalOpen(true);
                          }}
                        >
                          <ExternalLink size={16} />
                        </button>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              )}
            </Table.Root>
          </div>
        </div>
      )}
      {(data?.performance?.slowest_evaluations?.length || 0) >= 5 && (
        <div>
          <div className="pt-8">
            <ul className="list-disc ps-6">
              <li className="text-[16px] text-black font-normal leading-6 font-poppin">
                The following Evaluations were the{" "}
                <span className="text-danger">
                  {data?.performance?.slowest_evaluations?.length} slowest
                </span>{" "}
                in the Suite Run
              </li>
            </ul>
          </div>
          <div className="pt-8">
            <Table.Root
              variant="surface"
              size={"2"}
            >
              <Table.Header
                style={{
                  backgroundColor: "#fdfcfa",
                }}
              >
                <Table.Row>
                  <Table.ColumnHeaderCell
                    style={{ width: "200px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold  no-wrap"
                  >
                    Timestamp
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    className="border-r border-tableCellBorder text-sm font-semibold  no-wrap"
                  >
                    Test Run
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "150px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold  no-wrap"
                  >
                    Language
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "80px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold  "
                  >
                    Iteration
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "150px" }}
                    className="border-r border-tableCellBorder text-sm font-semibold "
                  >
                    Average Time
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "50px" }}
                    className="text-sm font-semibold "
                  >
                  </Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>
              {(loading || !data) ? (
                <Table.Body>
                  {Array(3)
                    ?.fill(3)
                    .map((item, i) => (
                      <Table.Row key={i} className="align-middle">
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={200} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={300} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={150} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={80} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder">
                          <Skeleton count={1} width={150} height={30} />
                        </Table.Cell>
                        <Table.Cell className="">
                          <Skeleton count={1} width={50} height={30} />
                        </Table.Cell>
                      </Table.Row>
                    ))}
                </Table.Body>
              ) : (
                <Table.Body>
                  {data?.performance?.slowest_evaluations?.map((item, i) => (
                    <Table.Row key={i} className="align-middle">
                      <Table.Cell className="border-r border-tableCellBorder ">
                        {moment.utc(item?.timestamp).local().format("MMM DD, h:mm:ss A")}
                      </Table.Cell>
                      <Table.Cell className="border-r border-tableCellBorder ">
                        {item?.test_name}
                      </Table.Cell>
                      <Table.Cell className="border-r border-tableCellBorder ">
                        {item?.variant_language}
                      </Table.Cell>
                      <Table.Cell className="border-r border-tableCellBorder ">
                        {item?.iteration_number}
                      </Table.Cell>
                      <Table.Cell className="border-r border-tableCellBorder">
                        {item?.replayed_elapsed_seconds.toFixed(0)} secs
                      </Table.Cell>
                      <Table.Cell className="">
                        <div className="">
                          <button
                            className="text-black/80 hover:text-black border-black/50 hover:underline transition-all duration-200"
                            onClick={() => {
                              setSelectedEvaluationId(item?.evaluation_id);
                              setSelectedVariantRunId(item?.variant_run_id);
                              setSelectedTestRunId(item?.test_run_id);
                              setIsTestResultModalOpen(true);
                            }}
                          >
                            <ExternalLink size={16} />
                          </button>
                        </div>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              )}
            </Table.Root>
          </div>
        </div>
      )}
    </div>
  )
}

const ErrorsSection = ({
  data,
  loading,
  setSelectedEvaluationId,
  setSelectedVariantRunId,
  setSelectedTestRunId,
  setIsTestResultModalOpen
}: {
  data: AnalyticsReportType | undefined,
  loading: boolean,
  setSelectedEvaluationId: (evaluationId: string) => void,
  setSelectedVariantRunId: (variantRunId: string) => void,
  setSelectedTestRunId: (testRunId: string) => void,
  setIsTestResultModalOpen: (isTestResultModalOpen: boolean) => void
}) => {
  return (
    <div className="my-20">
      {(data?.evaluation_errors?.length || 0) > 0 && (
        <div className="">
          <div className="bg-primary h-[78px] flex items-center ps-4 rounded">
            <h1 className="text-secondary font-poppin font-bold text-[30px]">
              Evaluation Errors
            </h1>
          </div>
          <div className="pt-6">
            <ul className="list-disc ps-6">
              <li className="text-[16px] text-black font-normal leading-6 font-poppin">
                The following
                <span className="text-danger"> errors</span> occurred
                during the Suite Run:
              </li>
            </ul>
          </div>
          <div className="pt-8">
            <Table.Root
              variant="surface"
              size={"2"}
            >
              <Table.Header
                style={{
                  backgroundColor: "#fdfcfa",
                }}
              >
                <Table.Row>
                  <Table.ColumnHeaderCell
                    style={{ width: "15%" }}
                    className="border-r border-tableCellBorder text-sm font-semibold "
                  >
                    Timestamp
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "25%" }}
                    className="border-r border-tableCellBorder text-sm font-semibold "
                  >
                    Test Name
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "60%" }}
                    className="border-r border-tableCellBorder text-sm font-semibold "
                  >
                    Error Summary
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "50px" }}
                    className="text-sm font-semibold "
                  >
                  </Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>

              {loading ? (
                <Table.Body>
                  {Array(2)
                    ?.fill(2)
                    .map((_, i) => (
                      <Table.Row key={i} className="align-middle">
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={100} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={200} height={30} />
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <Skeleton count={1} width={600} height={30} />
                        </Table.Cell>
                        <Table.Cell className=" ">
                          <Skeleton count={1} width={50} height={30} />
                        </Table.Cell>
                      </Table.Row>
                    ))}
                </Table.Body>

              ) : (
                <Table.Body>
                  {[...(data?.evaluation_errors || [])]
                    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
                    .map((item, i) => (
                      <Table.Row key={i} className="align-middle">
                        <Table.Cell className="border-r border-tableCellBorder ">
                          {moment.utc(item?.timestamp).local().format("MMM DD, h:mm:ss A")}
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          <div className="text-left">
                            {item?.test_name}
                          </div>
                        </Table.Cell>
                        <Table.Cell className="border-r border-tableCellBorder ">
                          {item?.evaluation_status_info?.split('**').map((text, index) =>
                            index % 2 === 0 ? text : <span className="font-bold" key={index}>{text}</span>
                          )}
                        </Table.Cell>
                        <Table.Cell className=" ">
                          <button
                            className="text-black/80 hover:text-black border-black/50 hover:underline transition-all duration-200"
                            onClick={() => {
                              setSelectedEvaluationId(item?.evaluation_id);
                              setSelectedVariantRunId(item?.variant_run_id);
                              setSelectedTestRunId(item?.test_run_id);
                              setIsTestResultModalOpen(true);
                            }}
                          >
                            <ExternalLink size={16} />
                          </button>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                </Table.Body>
              )}
            </Table.Root>
          </div>
        </div>
      )}
    </div>
  )
}


export default AnalyticsReports;
