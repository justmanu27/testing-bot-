/* eslint-disable react/display-name */
import { Box, Dialog, Flex, Grid } from "@radix-ui/themes";
import CustomButton from "../../../../elements/button";
import {
  User,
  Bot,
  Check,
  CircleSlash,
  X,
  Trash,
  SquareChevronRight,
  SquareChevronLeft,
  SquareActivity,
  CircleX,
  CircleCheck,
} from "lucide-react";
import React, { useContext, useEffect, useState } from "react";
import CustomSelect from "../../../../elements/select";
import useBaseline from "../../../../hooks/useBaseline";
import useTestRun from "../../../../hooks/useTestRuns";
import { GlobalStateContext } from "../../../../globalState";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import moment from "moment";
import {
  TestType,
  Message,
  GlobalStateType,
  BaselineType,
  EvaluationType,
  Option,
  TestRun,
  SuiteType,
  SubEvaluationType,
  VariantType,
  VariantRuns,
  Conversation,
} from "../../../../utils/typesInterface";
import HighlightedTextArea from "./textArea";
import UserHover from "../../userHover";
import DeleteModal from "../deleteModal";
import ElapsedTime from "../../elapsedTime";
import LoadingSpin from "react-loading-spin";
import CopyButton from "../../copyButton";
import { ViewReplayDetailsModal } from "./viewReplayDetails";
import { getEvaluationStatusColorClass } from "../../../../utils/statusColorClass";
import useTests from "../../../../hooks/useTests";
import ActionMenu from "./actionMenu";
import { getVariantLetter } from "../../../../utils/common";
import EditFrameworkModal from "../editSuite/editFramework";
import RebaselineModal from "./rebaselineModal";
import FeedbackModal from "./feedbackModal";

interface ModalProps {
  isTestResultModal: boolean;
  setIsTestResultModal: (isTestResultModal: boolean) => void;
  setIsEditTestModal: (isEditTestModal: boolean) => void;
  setIsEditVariantModal: (isEditVariantModal: boolean) => void;
  setIsEditBaselineModal: (isEditBaselineModal: boolean) => void;
  setIsEditSuiteSettingsModal: (isEditSuiteSettingsModal: boolean) => void;
}

const TestResultModal: React.FC<ModalProps> = ({
  isTestResultModal,
  setIsTestResultModal,
  setIsEditTestModal,
  setIsEditVariantModal,
  setIsEditBaselineModal,
  setIsEditSuiteSettingsModal
}: ModalProps) => {
  const {
    baselines,
    selectedBot,
    selectedSuite,
    selectedEnvironment,
    selectedTestRunId,
    selectedTestId,
    selectedVariantId,
    selectedEvaluationId,
    suiteLists,
    setSuiteLists,
    setSelectedTestId,
    setSelectedVariantRunId,
    setSelectedEvaluationId,
    setSelectedVariantId,
    setDefaultGeneratingMessage,
    setDefaultGeneratingDescription,
  } = useContext(GlobalStateContext) as GlobalStateType;
  const { fetchBaseline } = useBaseline();
  const { fetchTestRun, deleteTestRun } = useTestRun();
  const { fetchTest } = useTests();

  const [selectedEvaluation, setSelectedEvaluation] = useState<EvaluationType | null>(null);
  const [selectedBaseline, setSelectedBaseline] = useState<Option | null>(null);
  const [selectedSubEvaluation, setSelectedSubEvaluation] = useState<SubEvaluationType | null>(null);

  const [isDeleteModal, setIsDeleteModal] = useState(false);
  const [isFeedbackModal, setIsFeedbackModal] = useState(false);
  const [isRebaselineModal, setIsRebaselineModal] = useState(false);

  const [snippets, setSnippets] = useState<any[]>([]);
  const [panelOpen, setPanelOpen] = useState(false);

  const [screenshotIndex, setScreenshotIndex] = useState(0);
  const [isViewReplayDetailsModal, setIsViewReplayDetailsModal] = useState(false);

  const [testData, setTestData] = useState<TestType | null>(null);
  const [sortedTestRunData, setSortedTestRunData] = useState<TestRun | null>(null);

  const [isEditFrameworkModal, setIsEditFrameworkModal] = useState(false);

  const getFormattedJson = (json: Conversation | undefined) => { return json?.messages || [] };

  const fillOutSortedTestRunData = (testData: TestType, testRunData: TestRun) => {
    // create a map of variant id to created date
    const variantDateMap = testData?.variants?.reduce((acc: { [key: string]: { date: Date, id: string } }, variant: VariantType) => {
      acc[variant.id] = {
        date: new Date(variant.created_at),
        id: variant.id
      };
      return acc;
    }, {});

    // if no variantDateMap, return early
    if (!variantDateMap) return;

    // sort the variant runs by checking each variant_run.variant_id against the variantDateMap
    const sortedVariantRuns = testRunData?.variant_runs?.sort((a: VariantRuns, b: VariantRuns) => {
      const variantA = variantDateMap[a.variant_id];
      const variantB = variantDateMap[b.variant_id];
      const timeComparison = variantA.date.getTime() - variantB.date.getTime();
      return timeComparison === 0 ? (variantA.id < variantB.id ? -1 : 1) : timeComparison;
    });

    // update the test_run.variant_runs with the sortedVariantRuns
    const sortedTestRunData = { ...testRunData, variant_runs: sortedVariantRuns };
    setSortedTestRunData(sortedTestRunData);
    return sortedTestRunData;
  }

  useEffect(() => {
    if (!selectedTestRunId) return;
    if (!isTestResultModal) return;

    fetchTestRun(selectedTestRunId).then((testRunData) => {
      const testId = testRunData?.test_id;

      fetchBaseline(testId, setSelectedBaseline);
      fetchTest(testId).then((testData) => {
        setTestData(testData);
        setSelectedTestId(testId);

        const sortedData = fillOutSortedTestRunData(testData, testRunData);

        // if more than 1 variant run (or more than 1 evaluation), set setPanelOpen to true
        if (testRunData?.variant_runs?.length > 1 || testRunData?.variant_runs?.[0]?.evaluations?.length > 1) {
          setPanelOpen(true);
        }

        // set the selected Evaluation/Variant Run based on the params
        if (selectedEvaluationId) {
          // go through and find the variant run that has the evaluation
          let foundVariantRun;
          let foundEvaluation;

          for (const variantRun of testRunData?.variant_runs) {
            for (const evaluation of variantRun.evaluations) {
              if (evaluation.id === selectedEvaluationId) {
                foundVariantRun = variantRun;
                foundEvaluation = evaluation;
                break;
              }
            }
            if (foundEvaluation) {
              break;
            }
          }

          if (foundVariantRun && foundEvaluation) {
            setSelectedEvaluation(foundEvaluation);
            setSelectedVariantId(foundVariantRun.variant_id);
            setSelectedVariantRunId(foundVariantRun.id);
            return;
          }
        }

        // fallback, just set to the first evaluation in the first variant run
        setSelectedEvaluation(sortedData?.variant_runs?.[0]?.evaluations?.[0] ?? null);
        setSelectedEvaluationId(sortedData?.variant_runs?.[0]?.evaluations?.[0]?.id ?? null);
        setSelectedVariantId(sortedData?.variant_runs?.[0]?.variant_id || null);
        setSelectedVariantRunId(sortedData?.variant_runs?.[0]?.id || null);
      });
    });
  }, [isTestResultModal]);

  useEffect(() => {
    if (selectedEvaluation && baselines) {
      // if any baseline is passed in sub evaluations, set selected baseline to that baseline
      const passedBaseline = selectedEvaluation?.sub_evaluations?.find((subEval: SubEvaluationType) => subEval.status === "Pass");
      if (passedBaseline) {
        setSelectedBaseline(baselines?.find((baseline: BaselineType) => baseline?.id === passedBaseline?.baseline_id) || baselines?.[0]);
      } else {
        // otherwise, set selected baseline to the first baseline in the list from the sub evaluations
        const listOfBaselineIds = selectedEvaluation?.sub_evaluations?.map((subEval: SubEvaluationType) => subEval.baseline_id);
        setSelectedBaseline(baselines?.find((baseline: BaselineType) => listOfBaselineIds?.includes(baseline?.id)) || baselines?.[0]);
      }
    }
  }, [selectedEvaluation, baselines])

  useEffect(() => {
    if (selectedEvaluation && selectedBaseline) {
      const subEval = selectedEvaluation.sub_evaluations?.find((subEval: SubEvaluationType) => subEval.baseline_id === selectedBaseline.id) || null;
      if (subEval) {
        setSelectedSubEvaluation(subEval);
        setSnippets(subEval.problematic_snippets || []);
        return;
      }
    }
    // fallback, set to first sub evaluation
    if (selectedEvaluation && selectedEvaluation.sub_evaluations?.length) {
      const subEval = selectedEvaluation.sub_evaluations?.[0];
      setSelectedSubEvaluation(subEval);
      setSnippets(subEval.problematic_snippets || []);
    }
  }, [selectedEvaluation, selectedBaseline]);


  const refreshData = () => {
    if (!sortedTestRunData) return;
    if (!selectedTestRunId) return;
    if (!testData) return;

    fetchTestRun(selectedTestRunId).then((testRunData) => {
      const sortedData = fillOutSortedTestRunData(testData, testRunData);

      // set the selected Evaluation/Variant Run based on the params
      if (selectedEvaluationId) {
        // go through and find the variant run that has the evaluation
        let foundVariantRun;
        let foundEvaluation;

        for (const variantRun of testRunData?.variant_runs) {
          for (const evaluation of variantRun.evaluations) {
            if (evaluation.id === selectedEvaluationId) {
              foundVariantRun = variantRun;
              foundEvaluation = evaluation;
              break;
            }
          }
          if (foundEvaluation) {
            break;
          }
        }

        if (foundVariantRun && foundEvaluation) {
          setSelectedEvaluation(foundEvaluation);
          setSelectedVariantId(foundVariantRun.variant_id);
          setSelectedVariantRunId(foundVariantRun.id);
          return;
        }
      }

      // fallback, just set to the first evaluation in the first variant run
      setSelectedEvaluation(sortedData?.variant_runs?.[0]?.evaluations?.[0] ?? null);
      setSelectedEvaluationId(sortedData?.variant_runs?.[0]?.evaluations?.[0]?.id ?? null);
      setSelectedVariantId(sortedData?.variant_runs?.[0]?.variant_id || null);
      setSelectedVariantRunId(sortedData?.variant_runs?.[0]?.id || null);
    });
  }

  const checkShouldRefresh = () => {
    // if not currently visible, return false
    if (document.visibilityState !== "visible") return false;

    // if test run is running return true
    if (sortedTestRunData?.status === "Running") return true;
    if (sortedTestRunData?.status === "Evaluating") return true;

    // if any evaluations in the test run are running, return true
    if (sortedTestRunData?.variant_runs?.some((variantRun: VariantRuns) => variantRun.evaluations?.some((evaluation: EvaluationType) => evaluation.status === "Running"))) return true;
    if (sortedTestRunData?.variant_runs?.some((variantRun: VariantRuns) => variantRun.evaluations?.some((evaluation: EvaluationType) => evaluation.status === "Evaluating"))) return true;

    // return false by default
    return false;
  }

  // Refresh test run data every 5 seconds if it is currently running
  useEffect(() => {
    if (!sortedTestRunData) return;
    if (!testData) return;
    if (!selectedTestRunId) return;

    const checkAndUpdateInterval = () => {
      const intervalTime = 5000;

      return setInterval(() => {
        if (checkShouldRefresh()) {
          refreshData();
        }
      }, intervalTime);
    };

    let interval = checkAndUpdateInterval();

    const intervalChecker = setInterval(() => {
      clearInterval(interval);
      interval = checkAndUpdateInterval();
    }, 30000);

    const handleVisibilityChange = () => {
      if (checkShouldRefresh()) {
        refreshData();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      clearInterval(interval);
      clearInterval(intervalChecker);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [sortedTestRunData, testData, selectedTestRunId, selectedEvaluationId]);

  return (
    <>
      <Dialog.Root open={isTestResultModal} onOpenChange={(open) => {
        setIsTestResultModal(open);
        setSelectedEvaluation(null);
        setSelectedVariantId(null);
        setSelectedVariantRunId(null);
        setSelectedEvaluationId(null);
      }}>
        <Dialog.Content
          style={{
            width: "85vw",
            height: "85vh",
            maxWidth: "85vw",
            maxHeight: "85vh",
          }}
          className="overflow-hidden"
          aria-describedby={undefined}
        >
          <Grid
            columns={`${panelOpen ? "240px" : "20px"} 1fr`}
            className="h-full relative transition-[grid-template-columns] duration-200 ease-in-out"
          >
            <Box className="relative border-r border-[#e9e5e5] dark:border-[#4a4c4f]">
              <div
                className={`
                  transition-all duration-200 ease-in-out
                  ${panelOpen ? "w-[240px]" : "w-0"}
                  absolute top-0 left-0 h-full
                  overflow-y-auto
                  overflow-x-hidden
                `}
              >
                <div className="w-[240px] h-full" >
                  {sortedTestRunData?.variant_runs?.map((item: VariantRuns, index: number) => {
                    const { icon } = getEvaluationStatusColorClass(item?.status, sortedTestRunData?.status);
                    const variantLetter = getVariantLetter(index);
                    const variant = testData?.variants?.find((variant) => variant.id === item.variant_id);
                    return (
                      <div key={index} className="w-full">
                        <div className="gap-3 flex items-center p-4">
                          {icon}
                          <p className="font-light text-black dark:text-white whitespace-nowrap">
                            {`${variantLetter} - ${(variant?.language?.length ?? 0) > 15 ? variant?.language?.slice(0, 15) + "..." : variant?.language}`}
                          </p>
                        </div>

                        <div className="pl-6 bg-[#f4f3f2] dark:bg-[#333638] py-[5px]">
                          {item.evaluations?.map((evaluation: EvaluationType, evalIndex: number) => (
                            <div
                              key={evalIndex}
                              className={`px-3 h-[40px] mb-[4px] flex items-center gap-2.5 rounded-l-lg cursor-pointer
                                  ${selectedEvaluation?.id === evaluation?.id ?
                                  "bg-white dark:bg-black" :
                                  "bg-[#f4f3f2] dark:bg-[#333638] hover:bg-white/60 dark:hover:bg-black/60 duration-200 transition-all"
                                }
                                    `}
                              onClick={() => {
                                setSelectedEvaluation(evaluation);
                                setSelectedVariantRunId(item.id);
                                setSelectedEvaluationId(evaluation?.id);
                                setSelectedVariantId(item.variant_id);
                              }}
                            >
                              {getEvaluationStatusColorClass(evaluation?.status, sortedTestRunData?.status).icon}
                              <h3 className="text-sm text-black font-normal dark:text-white">
                                Iteration {`${evalIndex + 1}`}
                              </h3>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={() => setPanelOpen(!panelOpen)}
                className={`
                  p-2 hover:bg-lightgray dark:hover:bg-[#2e3135] transition-all duration-200 text-black/80 bg-white rounded-md border-[#e9e5e5] dark:border-[#4a4c4f]
                  absolute top-[58px] right-0 transform translate-x-1/2 z-10 focus:outline-none flex border
                  dark:bg-black dark:text-white
                `}
              >
                {!panelOpen ? <SquareChevronRight size={18} /> : <SquareChevronLeft size={18} />}
              </button>
            </Box>

            <Box className="flex flex-col h-[85vh]">
              <Dialog.Title className="border-b border-[#e9e5e5] dark:border-[#4a4c4f] flex items-center">
                <div className="ml-8 flex w-full items-center">
                  <div className="flex flex-row">
                    <CopyButton name={"Test Run URL"} url={`${window.location.href}?bot_id=${selectedBot?.id}&suite_id=${selectedSuite?.id}&environment_id=${selectedEnvironment?.id}&test_id=${selectedTestId}&test_run_id=${sortedTestRunData?.id}&variant_run_id=${selectedEvaluation?.variant_run_id}&evaluation_id=${selectedEvaluation?.id}&view_test_run=true`} />
                    <p className="text-black font-semibold text-lg dark:text-white">

                      {testData?.name?.length && testData?.name.length > 50 ? `${testData?.name.slice(0, 50)}...` : testData?.name}
                    </p>
                  </div>
                  <div className="flex ml-auto mr-4 flex-col py-4">
                    <div className="text-black font-light text-sm dark:text-white">
                      Executed by {<UserHover user_id={sortedTestRunData?.created_by || ""} border={false} />} on{" "}
                      <span className="font-medium">
                        {moment.utc(selectedEvaluation?.completed_at ?? sortedTestRunData?.created_at).local().format("MMM DD, Y [at] h:mm A")}
                      </span>
                    </div>
                    <p className="text-black/80 font-light text-xs ml-auto mt-2">
                      {selectedBot?.name} - {selectedSuite?.name} - {selectedEnvironment?.name}
                    </p>
                  </div>
                </div>
              </Dialog.Title>
              {(sortedTestRunData && testData && ["Pass", "Fail", "Mixed", "Error", "Running", "Evaluating", "Stopped"].includes(sortedTestRunData.status)) ? (
                selectedEvaluation && !["Running", "Evaluating", "Stopped"].includes(selectedEvaluation?.status) ? (
                  <div className="px-5 py-5 flex flex-col overflow-auto">
                    <div className="">
                      <p className="text-black/75 dark:text-white text-xs mb-2">
                        This Evaluation was performed using the Suite{" "}
                        <button
                          onClick={() => setIsEditFrameworkModal(true)}
                          className="text-[#388AEB] underline"
                        >
                          Evaluation Framework.
                        </button>
                      </p>
                      <div className={`bg-${selectedEvaluation?.status === "Pass" ? "successLight" : "dangerLight"} px-6 py-5 rounded-lg mb-5 flex flex-col`}>
                        <div className="flex items-center">
                          <div className={`bg-[${selectedEvaluation?.status === "Pass" ? "#54CA6E" : "#E1654A"}] p-2 rounded-2xl flex items-center justify-center`}>
                            {selectedEvaluation?.status === "Pass" ? (
                              <Check color="#ffffff" size={14} />
                            ) : (
                              <X color="#ffffff" size={14} />
                            )}
                          </div>
                          <h1 className="text-black text-base font-normal ml-4">{selectedEvaluation?.status}</h1>
                          <div className="ml-auto">
                            <CustomButton
                              color="gray"
                              variant="outline"
                              className="text-xs dark:bg-black"
                              svgIcon={selectedEvaluation?.status === "Pass" ? <CircleX size={14} /> : <CircleCheck size={14} />}
                              onClick={() => {
                                setIsFeedbackModal(true);
                              }}
                            >
                              This should have {selectedEvaluation?.status === "Pass" ? "failed" : "passed"}
                            </CustomButton>
                          </div>
                        </div>
                        <p className="text-black text-sm font-normal mt-6 mb-2">
                          {selectedEvaluation?.overridden ? (
                            <>
                              This Evaluation was overridden to {selectedEvaluation?.status}. Click the feedback thumbs down to view details or undo the override.
                            </>
                          ) : (
                            <>
                              {selectedEvaluation?.status_info?.split('**').map((text, index) =>
                                index % 2 === 0 ? text : <strong key={index}>{text}</strong>
                              )}
                            </>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-end w-full space-x-4 py-2">
                      <div className="w-full flex items-center justify-center text-sm px-3 ml-[36px] pb-2 ">
                        Replayed Conversation
                      </div>

                      {testData?.baselines_enabled && (
                        <>
                          <hr className="h-[64px] w-[1px] border-none outline-none bg-[#d9d9d9] dark:bg-[#4a4c4f] text-[#d9d9d9]" />

                          <div className="w-full flex pb-2">
                            <div className="flex flex-col w-full">
                              {selectedSubEvaluation ? (
                                selectedSubEvaluation?.status === "Pass" ? (
                                  <div className="text-xs opacity-80">
                                    This Baseline <span className="text-success">passed</span> during Evaluation.
                                  </div>
                                ) : (
                                  <div className="text-xs opacity-80">
                                    This Baseline <span className="text-danger">failed</span> during Evaluation.
                                  </div>
                                )) : (
                                <div className="text-xs opacity-80">This Baseline was not considered during Evaluation</div>
                              )}
                              <div className="flex w-full">
                                <div className="w-full bg-white dark:bg-[#292d30] flex">
                                  <div className="w-full">
                                    <CustomSelect
                                      placeholder="Select Baseline"
                                      selectedValue={baselines?.find((baseline: BaselineType) => baseline?.id == selectedBaseline?.id)}
                                      options={baselines?.map((baseline: BaselineType) => ({
                                        id: baseline?.id,
                                        name: baseline?.name,
                                      }))}
                                      onSelectChange={(selectedOption) => {
                                        setSelectedBaseline(selectedOption);
                                      }}
                                      isAddedBtn={false}
                                    />
                                  </div>
                                  <CustomButton
                                    variant="outline"
                                    color="gray"
                                    className="mt-1 ml-4 text-sm"
                                    svgIcon={<SquareActivity size={14} />}
                                    onClick={() => {
                                      setIsRebaselineModal(true);
                                    }}
                                  >
                                    Rebaseline
                                  </CustomButton>
                                </div>
                              </div>
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                    <div className="flex-1 px-4 pt-1 pb-8 bg-[#fdfcfa] dark:bg-[#2a2d30] border-2 border-[#f0eeef] dark:border dark:border-[#4a4c4f] dark:rounded rounded ">
                      <div className="flex justify-end w-full mt-2">
                        <ActionMenu
                          selectedEvaluation={selectedEvaluation}
                          selectedBaseline={selectedBaseline as BaselineType}
                          baselines={baselines}
                          test={testData}
                          variantId={selectedVariantId || ""}
                          setIsViewReplayDetailsModal={setIsViewReplayDetailsModal}
                          setIsEditBaselineModal={setIsEditBaselineModal}
                          setIsEditTestModal={setIsEditTestModal}
                          setIsEditSuiteSettingsModal={setIsEditSuiteSettingsModal}
                          setIsEditVariantModal={setIsEditVariantModal}
                          setIsEditFrameworkModal={setIsEditFrameworkModal}
                        />
                      </div>
                      <div className="flex flex-col">
                        {(() => {
                          // Get the evaluation messages
                          const evaluationMessages = getFormattedJson(selectedEvaluation?.conversation_json) || [];
                          // Get the baseline messages
                          const matchingBaseline = baselines?.find((baseline: BaselineType) => baseline?.id === selectedBaseline?.id);
                          const baselineMessages = getFormattedJson(matchingBaseline?.conversation_json) || [];

                          // Determine the maximum number of messages to display
                          const maxMessages = Math.max(evaluationMessages.length, baselineMessages.length);

                          // Create an array of indices to map over
                          return Array.from({ length: maxMessages }, (_, i) => i).map((index) => {
                            // Get the current evaluation message (or null if we've run out)
                            const evaluationMessage = index < evaluationMessages.length ? evaluationMessages[index] as Message : null;
                            // Get the current baseline message (or null if we've run out)
                            const baselineMessage = index < baselineMessages.length ? baselineMessages[index] as Message : null;

                            const sharedMessage = evaluationMessage ?? baselineMessage;

                            // Keep track of bot message count to index into elapsed times array
                            let botMessageCount = 0;
                            evaluationMessages.slice(0, index).forEach((msg: Message) => { if (msg?.role === 'bot') botMessageCount++ });
                            const elapsedTime = selectedEvaluation?.replayed_elapsed_seconds_separated?.[botMessageCount] || 0;

                            return (
                              <div key={index}>
                                {sharedMessage?.role === "user" && (
                                  <div className="flex gap-3 items-end mt-4">
                                    <div className="bg-[#f6f5f3] dark:bg-[#303336] rounded-full border p-1.5 border-black/20">
                                      <User size={24} color="gray" className="dark:text-[#959697]" />
                                    </div>
                                    <div className="h-full p-4 bg-white w-full border border-[#d0d0d0] dark:border dark:bg-[#222428] text-[#8e8e8d] dark:text-[#959697] rounded-md text-sm font-normal resize-none whitespace-pre-wrap">
                                      {sharedMessage.content}
                                    </div>
                                  </div>
                                )}
                                {sharedMessage?.role === "bot" && (
                                  <div className="flex flex-col">
                                    <div className="w-full flex items-stretch gap-3 space-y-4">
                                      <div className="mt-auto bg-[#388aeb] rounded-full p-1.5 flex items-center justify-center border border-secondary">
                                        <Bot size={24} color="#ffff" className="" />
                                      </div>

                                      <div className="flex-1">
                                        <HighlightedTextArea
                                          isBaseline={false}
                                          content={evaluationMessage?.content || ""}
                                          snippets={snippets}
                                        />
                                      </div>
                                      {testData?.baselines_enabled && (<>
                                        <div className="w-[1px] bg-[#d9d9d9] dark:bg-[#4a4c4f]" />
                                        <div className="flex-1">
                                          <HighlightedTextArea
                                            isBaseline={true}
                                            content={baselineMessage?.content || ""}
                                            snippets={snippets}
                                          />
                                        </div>
                                      </>)}
                                    </div>
                                    <div className="text-xs ml-14 my-2 flex gap-2 items-center" >
                                      <p>
                                        Response time: {elapsedTime.toFixed(2)} seconds
                                      </p>
                                      {selectedEvaluation?.screenshots && selectedEvaluation?.screenshots?.length > 0 && (<>
                                        <div className="w-[1px] h-4 bg-[#d9d9d9] dark:bg-[#4a4c4f]" />
                                        <button
                                          className="hover:underline"
                                          onClick={() => {
                                            setScreenshotIndex(botMessageCount + 1);
                                            setIsViewReplayDetailsModal(true);
                                          }}
                                        >
                                          View Screenshot
                                        </button>
                                      </>)}
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          });
                        })()}
                      </div>
                      {["Mixed", "Pass", "Fail"].includes(selectedEvaluation?.status || "") && (
                        selectedEvaluation?.replayed_elapsed_seconds_separated
                        && selectedEvaluation?.replayed_elapsed_seconds_separated?.length > 1) && (
                          <div className="mt-8">
                            <ElapsedTime time={selectedEvaluation?.replayed_elapsed_seconds || 0} />
                          </div>
                        )}
                    </div>
                    <div className="pt-5">
                      <CustomButton
                        variant="outline"
                        color="red"
                        svgIcon={<Trash size={17} />}
                        isDanger
                        onClick={() => {
                          setIsDeleteModal(true);
                        }}
                      >
                        {`Delete ${testData?.name?.length && testData?.name.length > 60 ? `${testData?.name.slice(0, 60)}...` : testData?.name} Test Run (${moment.utc(selectedEvaluation?.created_at).local().format("MMM DD, Y [at] h:mm A")})`}
                      </CustomButton>
                    </div>
                  </div>
                ) : (
                  <>
                    {selectedEvaluation?.status === "Stopped" && (
                      <div className="px-5 py-5 flex flex-col overflow-auto">
                        <div className=" bg-[#f0f0f0] px-6 py-5 rounded-lg flex items-start gap-4">
                          <div className="mt-0.5">
                            <div className="bg-black p-1 rounded-2xl flex items-center justify-center ">
                              <CircleSlash color="#ffffff" size={14} />
                            </div>
                          </div>
                          <div className="flex flex-col ">
                            <h1 className="text-black text-base font-normal">Stopped</h1>
                            <div className="text-black text-sm font-normal pb-2">This Test Run was stopped by {<UserHover user_id={sortedTestRunData.last_updated_by} />} on {moment.utc(sortedTestRunData.last_updated_at).local().format("MMM DD, Y [at] h:mm A")}.</div>
                          </div>
                        </div>

                        <div className="pt-5">
                          <CustomButton
                            variant="outline"
                            color="red"
                            svgIcon={<Trash size={17} />}
                            isDanger
                            onClick={() => {
                              setIsDeleteModal(true);
                            }}
                          >
                            {`Delete ${testData?.name?.length && testData?.name.length > 60 ? `${testData?.name.slice(0, 60)}...` : testData?.name} Test Run (${moment.utc(sortedTestRunData?.created_at).local().format("MMM DD, Y [at] h:mm A")})`}
                          </CustomButton>
                        </div>
                      </div>
                    )}
                    {selectedEvaluation?.status === "Running" && (
                      <div className="px-5 py-5 flex flex-col overflow-auto">
                        <div className="mb-5">
                          <div className={`bg-primary px-6 py-5 rounded-lg mb-5 flex flex-col`}>
                            <div className="flex items-center">
                              <div className={`p-2 rounded-2xl flex items-center justify-center`}>
                                <LoadingSpin
                                  size="24px"
                                  primaryColor="#388aeb"
                                  secondaryColor="#dde4ee"
                                  width={"3px"}
                                />
                              </div>
                              <h1 className="text-black text-base font-normal ml-2">Running</h1>
                            </div>
                            <p className="text-black text-sm font-normal mt-4 mb-2">This Evaluation is currently running. You can select a completed Evaluation in the menu or wait for this one to complete.</p>
                          </div>
                        </div>
                        <div className="pt-5">
                          <CustomButton
                            variant="outline"
                            color="red"
                            svgIcon={<Trash size={17} />}
                            isDanger
                            onClick={() => {
                              setIsDeleteModal(true);
                            }}
                          >
                            {`Delete ${testData?.name?.length && testData?.name.length > 60 ? `${testData?.name.slice(0, 60)}...` : testData?.name} Test Run (${moment.utc(sortedTestRunData?.created_at).local().format("MMM DD, Y [at] h:mm A")})`}
                          </CustomButton>
                        </div>
                      </div>
                    )}
                    {selectedEvaluation?.status === "Evaluating" && (
                      <div className="px-5 py-5 flex flex-col overflow-auto">
                        <div className="mb-5">
                          <div className={`bg-primary px-6 py-5 rounded-lg mb-5 flex flex-col`}>
                            <div className="flex items-center">
                              <div className={`p-2 rounded-2xl flex items-center justify-center`}>
                                <LoadingSpin
                                  size="24px"
                                  primaryColor="#388aeb"
                                  secondaryColor="#dde4ee"
                                  width={"3px"}
                                />
                              </div>
                              {selectedEvaluation?.status === "Evaluating" && (
                                <h1 className="text-black text-base font-normal ml-2">Evaluating Results</h1>
                              )}
                            </div>
                            <p className="text-black text-sm font-normal mt-4 mb-2">The conversation is currently being Evaluated. You can select a completed Evaluation in the menu or wait for this one to complete.</p>
                          </div>
                        </div>
                        <div className="pt-5">
                          <CustomButton
                            variant="outline"
                            color="red"
                            svgIcon={<Trash size={17} />}
                            isDanger
                            onClick={() => {
                              setIsDeleteModal(true);
                            }}
                          >
                            {`Delete ${testData?.name?.length && testData?.name.length > 60 ? `${testData?.name.slice(0, 60)}...` : testData?.name} Test Run (${moment.utc(sortedTestRunData?.created_at).local().format("MMM DD, Y [at] h:mm A")})`}
                          </CustomButton>
                        </div>
                      </div>
                    )}
                  </>
                )
              ) : (
                <div className="px-5 py-5 mr-4 h-[90vh] flex flex-col">
                  <Skeleton height={120} className="mb-4 " />
                  <Skeleton height={40} className="mb-4" />
                  <Skeleton height={400} className="mb-4" />
                </div>
              )}
              <div className="bg-white dark:bg-black border-t px-3 py-0.5 border-[#e9e5e5] dark:border-t dark:border-[#434447] w-full mt-auto">
                <Flex gap="3" justify="end">
                  <div className="py-2">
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
                </Flex>
              </div>
            </Box>
          </Grid>
        </Dialog.Content>

        {
          isDeleteModal && (
            <DeleteModal
              onClick={() => {
                if (selectedTestRunId) {
                  deleteTestRun(selectedTestRunId);
                  setIsDeleteModal(false);
                  setIsTestResultModal(false);
                }
              }}
              description={`Are you sure you want to delete this Test Run for ${testData?.name?.length && testData?.name.length > 60 ? `${testData?.name.slice(0, 60)}...` : testData?.name}? This action can not be undone.`}
              isDeleteModal={isDeleteModal}
              setIsDeleteModal={setIsDeleteModal}
              title={`Delete Test Run`}
            />
          )
        }
        {isViewReplayDetailsModal && selectedEvaluation && (
          <ViewReplayDetailsModal
            evaluation={selectedEvaluation}
            isViewReplayDetailsModal={isViewReplayDetailsModal}
            setIsViewReplayDetailsModal={setIsViewReplayDetailsModal}
            initialScreenshotIndex={screenshotIndex}
          />
        )}
        {isEditFrameworkModal && selectedSuite && (
          <EditFrameworkModal
            isEditFrameworkModal={isEditFrameworkModal}
            setIsEditFrameworkModal={setIsEditFrameworkModal}
            specificSuite={suiteLists.find((s) => s.id === selectedSuite.id) as SuiteType}
            specificSuiteId={(selectedSuite as SuiteType).id}
          />
        )}
        {isRebaselineModal && (
          <RebaselineModal
            isRebaselineModal={isRebaselineModal}
            setIsRebaselineModal={setIsRebaselineModal}
            subEvaluationId={selectedSubEvaluation?.id || ""}
            selectedBaseline={selectedBaseline as BaselineType}
            testName={testData?.name || ""}
            onFinishRebaseline={refreshData}
          />
        )}
        {isFeedbackModal && selectedEvaluation && sortedTestRunData && (
          <FeedbackModal
            isFeedbackModal={isFeedbackModal}
            setIsFeedbackModal={setIsFeedbackModal}
            evaluation={selectedEvaluation as EvaluationType}
            isSuiteRun={sortedTestRunData.suite_run_id !== null}
            onFinishFeedback={(rebaselineOption) => {
              let formatted = "";
              if (rebaselineOption === "single") {
                formatted = "this Evaluation"
              } else if (rebaselineOption === "test_run") {
                formatted = `all ${selectedEvaluation?.status}ed Evaluations in this Test Run`
              } else if (rebaselineOption === "suite_run") {
                formatted = `all ${selectedEvaluation?.status}ed Evaluations in this Suite Run`
              }
              // refresh data after 5 seconds
              setTimeout(() => {
                refreshData();
              }, 5_000);

              // update suite lists set specific suite status to Generating Framework
              if (selectedSuite) {
                setSuiteLists(suiteLists.map((suite) => {
                  if (suite.id === selectedSuite.id) {
                    return { ...suite, status: "Generating Framework" };
                  }
                  return suite;
                }));
              }
              setDefaultGeneratingMessage(`Updating Framework based on Feedback...`);
              setDefaultGeneratingDescription(`Once your Framework is updated, ${formatted} will be re-evaluated.`);
              setIsEditFrameworkModal(true);
            }}
          />
        )}
      </Dialog.Root>
    </>
  );
};


TestResultModal.displayName = "TestResultModal";

export default TestResultModal;
