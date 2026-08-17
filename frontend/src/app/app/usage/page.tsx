"use client";
import React, { useContext, useEffect, useState } from "react";
import { GlobalStateType, UsageTimeSavedSub, UsageTimeSaved, UsageEvaluationsFlagged, UsageLanguage } from "../../../utils/typesInterface";
import { GlobalStateContext } from "../../../globalState";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import useUsage from "../../../hooks/useUsage";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  ShieldCheck,
  ListChecks,
  SearchCheck,
  Bot,
  Layers,
  TrendingUp,
  TrendingDown,
  FileChartLine,
  MessageCircleQuestion,
  AppWindow
} from "lucide-react";
import dynamic from "next/dynamic";
import InfoMark from "@/app/components/infoMark";


const TimeSavedChart = dynamic(
  () => import("../../components/analyticsCharts/usage/timeSaved"),
  { ssr: false }
);

const EvaluationsFlagChart = dynamic(
  () => import("../../components/analyticsCharts/usage/evaluationsFlag"),
  { ssr: false }
);

const LanguageDonut = dynamic(
  () => import("../../components/analyticsCharts/usage/languageDonut"),
  { ssr: false }
);

enum TimeSavedOptions {
  AllTime = "All Time",
  ThisMonth = "This Month",
  LastMonth = "Last Month",
}


const Usage = () => {
  const {
    userId,
    organizationId,
  } = useContext(GlobalStateContext) as GlobalStateType;

  const [timeSavedOption, setTimeSavedOption] = useState(TimeSavedOptions.ThisMonth);
  const [timeSavedData, setTimeSavedData] = useState<UsageTimeSavedSub | null>(null);

  const {
    usageTimeSavedData,
    fetchUsageTimeSaved,
    isUsageTimeSavedLoading,
    usageEvaluationsFlaggedData,
    fetchUsageEvaluationsFlagged,
    isUsageEvaluationsFlaggedLoading,
    usageNumericalCountsData,
    fetchUsageNumericalCounts,
    isUsageNumericalCountsLoading,
    usageLanguageData,
    fetchUsageLanguage,
    isUsageLanguageLoading
  } = useUsage();


  useEffect(() => {
    if (!userId) return;
    fetchUsageTimeSaved();
    fetchUsageEvaluationsFlagged();
    fetchUsageNumericalCounts();
    fetchUsageLanguage();
  }, [userId, organizationId]);


  useEffect(() => {
    if (!usageTimeSavedData) return;

    if (timeSavedOption == TimeSavedOptions.AllTime) {
      setTimeSavedData(usageTimeSavedData.all_time);
    } else if (timeSavedOption == TimeSavedOptions.ThisMonth) {
      setTimeSavedData(usageTimeSavedData.current_month);
    } else if (timeSavedOption == TimeSavedOptions.LastMonth) {
      setTimeSavedData(usageTimeSavedData.last_month);
    }

  }, [usageTimeSavedData, timeSavedOption])

  return (
    <div className="z-0 gap-6 h-full flex flex-col mainContainer">
      <div className=" border-2 rounded-lg border-[#f0f0f0] dark:bg-[#212427] dark:border-[#434447] bg-white mt-8 p-4">
        <h1 className="font-semibold font-poppin text-3xl dark:text-white text-dark">
          Usage Dashboard
        </h1>
        <p className="text-[#9e9fa0] font-poppin text-base font-normal mt-2 ">
          Your Organization&apos;s monthly usage in the bottest.ai platform.
        </p>
      </div>
      <div className="flex flex-col gap-6 mb-6">
        <div className="flex flex-row gap-6">
          <div className="w-full h-72 border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
            <TimeSavedBlock timeSavedOption={timeSavedOption} setTimeSavedOption={setTimeSavedOption} timeSavedData={timeSavedData} isLoading={isUsageTimeSavedLoading} />
          </div>
          <div className="flex flex-row gap-6 w-1/2">
            <div className="flex flex-col gap-6 w-full">
              <div className="w-full h-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
                <ListItemBlock name="Bots" description="The total number of Bots within your Organization." number={usageNumericalCountsData?.bot_count ?? 0} delta={usageNumericalCountsData?.delta_bot_count ?? 0} icon={<Bot size={20} />} isLoading={isUsageNumericalCountsLoading} />
              </div>
              <div className="w-full h-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
                <ListItemBlock name="Suites" description="The total number of Suites (organizated collections of Tests) within your Organization." number={usageNumericalCountsData?.suite_count ?? 0} delta={usageNumericalCountsData?.delta_suite_count ?? 0} icon={<Layers size={20} />} isLoading={isUsageNumericalCountsLoading} />
              </div>
            </div>
            <div className="flex flex-col gap-6 w-full">
              <div className="w-full h-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
                <ListItemBlock name="URLs" description="The total number of Environments (unique chatbot URLs) your Organization is testing across." number={usageNumericalCountsData?.environment_count ?? 0} delta={usageNumericalCountsData?.delta_environment_count ?? 0} icon={<AppWindow size={20} />} isLoading={isUsageNumericalCountsLoading} />
              </div>
              <div className="w-full h-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
                <ListItemBlock name="Tests" description="The total number of Tests within your Organization." number={usageNumericalCountsData?.test_count ?? 0} delta={usageNumericalCountsData?.delta_test_count ?? 0} icon={<ShieldCheck size={20} />} isLoading={isUsageNumericalCountsLoading} />
              </div>
            </div>
          </div>
        </div>
        <div className="flex flex-row gap-6">
          <div className="w-full min-h-[586px] border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
            <LanguageDonutBlock usageLanguageData={usageLanguageData} isLoading={isUsageLanguageLoading} />
          </div>
          <div className="flex flex-col gap-6 w-full justify-between">
            <div className="w-full h-72 border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
              <EvaluationsBlock usageEvaluationsFlaggedData={usageEvaluationsFlaggedData} isLoading={isUsageEvaluationsFlaggedLoading} />
            </div>
            <div className="flex flex-row gap-6 w-full">
              <div className="flex flex-col gap-6 w-full">
                <div className="w-full h-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
                  <ListItemBlock name="Unique Languages" description="The total number of unique languages your Organization is testing across." number={usageLanguageData?.language_count ?? 0} delta={usageLanguageData?.language_count_delta ?? 0} icon={<FileChartLine size={20} />} isLoading={isUsageLanguageLoading} />
                </div>
                <div className="w-full h-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
                  <ListItemBlock name="Language Evaluations Flagged" description="The total number of flagged (Failed) Evaluations that occured in a non-primary language while the primary language Passed. This tracks the number of times bottest.ai flagged an issue that wouldn't otherwise be caught without multi-language Testing." number={usageLanguageData?.language_evaluations_flagged ?? 0} delta={usageLanguageData?.language_evaluations_flagged_delta ?? 0} icon={<MessageCircleQuestion size={20} />} isLoading={isUsageLanguageLoading} />
                </div>
              </div>
              <div className="flex flex-col gap-6 w-full">
                <div className="w-full h-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
                  <ListItemBlock name="Generated Reports" description="The total number generated Analytics Reports that compare a Suite Run to a Baseline Run (highlighting quality and performance issues)." number={usageNumericalCountsData?.generated_reports_count ?? 0} delta={usageNumericalCountsData?.delta_generated_reports_count ?? 0} icon={<FileChartLine size={20} />} isLoading={isUsageNumericalCountsLoading} />
                </div>
                <div className="w-full h-full border-2 rounded-lg bg-white dark:bg-[#212427] border-[#f0f0f0] dark:border-[#434447]">
                  <ListItemBlock name="Generated Variants" description="The total number of Variants (AI-generated variations of a Test with alternative phrasing or different languages) bottest.ai has generated." number={usageNumericalCountsData?.generated_variants_count ?? 0} delta={usageNumericalCountsData?.delta_generated_variants_count ?? 0} icon={<MessageCircleQuestion size={20} />} isLoading={isUsageNumericalCountsLoading} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

  );
};


const LanguageDonutBlock = ({
  usageLanguageData,
  isLoading
}: {
  usageLanguageData: UsageLanguage | null;
  isLoading: boolean;
}) => {
  if (!usageLanguageData || isLoading) return (
    <div className="flex flex-col w-full h-full p-4">
      <Skeleton width={"100%"} height={520} />
    </div>
  );

  return (
    <div className="flex flex-col w-full h-full p-4">
      <div className="flex flex-row items-center justify-between w-full pb-3 border-b border-[#f0f0f0] dark:border-[#434447]">
        <div className="text-sm text-black/50 dark:text-white/50">
          Evaluations by Language
        </div>
        <InfoMark info="The total number of Evaluations performed in your Organization, organized by language." />
      </div>
      <div className="w-full h-full p-8">
        {usageLanguageData.languages.length > 0 ? (
          <LanguageDonut languages={usageLanguageData.languages} evaluation_counts={usageLanguageData.evaluation_counts} />
        ) : (
          <div className="flex flex-col w-full h-full justify-center items-center">
            <p className="text-sm text-black/50 dark:text-white/50">No data available</p>
          </div>
        )}
      </div>
    </div>

  )
}


const EvaluationsBlock = ({
  usageEvaluationsFlaggedData,
  isLoading
}: {
  usageEvaluationsFlaggedData: UsageEvaluationsFlagged | null;
  isLoading: boolean;
}) => {
  if (!usageEvaluationsFlaggedData || isLoading) return (
    <div className="flex flex-col w-full h-full p-4">
      <Skeleton width={"100%"} height={245} />
    </div>
  );

  return (
    <div className="flex flex-col w-full h-full p-4">
      <div className="flex flex-row items-center justify-between w-full pb-3 border-b border-[#f0f0f0] dark:border-[#434447]">
        <div className="text-sm text-black/50 dark:text-white/50">
          Evaluations in the last 30 days
        </div>
        <InfoMark info="The number of Evaluations performed and flagged (Failed) in the last 30 days." />
      </div>
      <div className="w-full h-full">
        <EvaluationsFlagChart data={usageEvaluationsFlaggedData} />
      </div>
    </div>
  )
}

const TimeSavedBlock = ({
  timeSavedOption,
  setTimeSavedOption,
  timeSavedData,
  isLoading
}: {
  timeSavedOption: TimeSavedOptions;
  setTimeSavedOption: (option: TimeSavedOptions) => void;
  timeSavedData: UsageTimeSavedSub | null;
  isLoading: boolean;
}) => {
  if (!timeSavedData || timeSavedData.entries.length == 0 || isLoading) return (
    <div className="flex flex-col w-full h-full px-4 justify-center">
      <Skeleton width={"100%"} height={245} />
    </div>
  );

  // get the latest entry (not forecasted)
  let lastEntry = timeSavedData.entries[0];
  for (const entry of timeSavedData.entries) {
    if (entry.timestamp > lastEntry.timestamp && !entry.is_forecasted) {
      lastEntry = entry;
    }
  }

  return (
    <div className="flex flex-col w-full h-full">
      <div className="flex flex-row justify-between">
        {Object.values(TimeSavedOptions).map((option, i) => (
          <button
            key={i}
            className={`
              w-full text-center justify-center items-center flex border-b border-[#f0f0f0] dark:border-[#434447]
            `}
            onClick={() => setTimeSavedOption(option)}
          >
            <div className={`
              m-2 rounded-lg w-full h-8 text-center justify-center items-center flex text-sm transition-all duration-200
              ${timeSavedOption == option ? "bg-[#f0f0f0] dark:bg-[#434447]" : "hover:bg-[#f0f0f0]/50 dark:hover:bg-[#434447]/50"}
            `}>
              {option}
            </div>
          </button>
        ))}
      </div>
      <div className="flex flex-row flex-1">
        <div className="flex flex-col w-1/3 p-4 border-r border-[#f0f0f0] dark:border-[#434447]">
          <div className="flex flex-row items-center justify-between w-full pb-6">
            <div className="text-sm text-black/50 dark:text-white/50">
              Time Saved
            </div>
            <InfoMark info="Time Saved calculation assumes that a human tester takes 2 minutes to run an individual Evaluation, and 10 minutes to document results after a full Suite Run." />
          </div>
          <div className="border-b border-[#f0f0f0] dark:border-[#434447] pb-4 flex items-end justify-between">
            <div className="text-3xl 2xl:text-4xl font-bold text-[#388aeb]">
              {Math.round(lastEntry.time_saved / 60).toLocaleString()}
              <span className="text-sm font-normal text-black dark:text-white ml-2">
                hours
              </span>
            </div>
            {timeSavedData.delta ? (
              <div className="mb-0.5">
                <DeltaItem delta={Math.round(timeSavedData.delta / 60)} />
              </div>
            ) : null}
          </div>
          <div className="flex flex-col h-full text-sm text-black/50 dark:text-white/50 pt-6 pb-4 justify-between">

            <div className="flex flex-row items-center">
              <ListChecks size={16} className="mr-2" />
              {lastEntry.suite_run_count.toLocaleString()}
              <span className="ml-1">
                Suite Runs
              </span>
            </div>
            <div className="flex flex-row items-center">
              <SearchCheck size={16} className="mr-2" />
              {lastEntry.evaluation_count.toLocaleString()}
              <span className="ml-1">
                Evaluations
              </span>
            </div>
          </div>
        </div>
        <div className="w-full pr-4 h-full items-center justify-center flex">
          {timeSavedData && <TimeSavedChart data={timeSavedData.entries} yearly_formatter={timeSavedOption == TimeSavedOptions.AllTime} />}
        </div>
      </div>
    </div>
  )
}

const ListItemBlock = ({
  name,
  description,
  number,
  delta,
  icon,
  isLoading
}: {
  name: string;
  description: string;
  number: number;
  delta: number;
  icon: React.ReactNode;
  isLoading: boolean;
}) => {
  if (isLoading) return (
    <div className="flex flex-col justify-between p-4">
      <Skeleton width={"100%"} height={80} />
    </div>
  );

  return (
    <div className="flex flex-col justify-between p-4">
      <div className="flex flex-row items-center justify-between w-full border-b border-[#f0f0f0] dark:border-[#434447] pb-3">
        <div className="text-sm text-black/50 dark:text-white/50 whitespace-nowrap">
          {name}
        </div>
        <InfoMark info={description} />
      </div>
      <div className="flex flex-row pt-4 justify-between w-full">
        <div className="flex flex-row items-start">
          <span className="text-4xl font-bold text-[#388aeb] ml-2">
            {number.toLocaleString()}
          </span>
          {/* <span className="ml-2 text-black/50">
            {icon}
          </span> */}
        </div>
        {delta != 0 && <DeltaItem delta={delta} />}
      </div>
    </div>
  )
}

const DeltaItem = ({
  delta
}: {
  delta: number;
}) => {
  return (
    <Tooltip.Provider>
      <Tooltip.Root delayDuration={300}>
        <Tooltip.Trigger asChild>
          <div className={`flex text-xs 2xl:text-sm font-normal flex-row items-center mt-4 cursor-pointer opacity-80 hover:opacity-100 transition-all duration-200 ${delta >= 0 ? "text-success" : "text-danger"} ml-2`}>
            {delta >= 0 ? <TrendingUp size={16} /> : <TrendingDown size={16} />}
            <span className="ml-1">
              {delta >= 0 ? `+${delta.toLocaleString()}` : delta.toLocaleString()}
            </span>
          </div>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black text-xs text-center" sideOffset={5}>
            Change since last month
            <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}


export default Usage;
