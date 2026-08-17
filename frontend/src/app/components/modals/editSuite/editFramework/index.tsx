import { Dialog } from "@radix-ui/themes";
import { FeedbackType, FrameworkStepType, SuiteType, GlobalStateType } from "@/utils/typesInterface";
import useFramework from "../../../../../hooks/useFramework";
import { useContext, useEffect, useState } from "react";
import Skeleton from "react-loading-skeleton";
import CustomButton from "../../../../../elements/button";
import useUpdateSuite from "@/hooks/useUpdateSuite";
import { Plus, Trash, Search } from "lucide-react";
import UserHover from "@/app/components/userHover";
import moment from "moment";
import useSuites from "@/hooks/useSuites";
import { GlobalStateContext } from "@/globalState";
import * as heroLottie from "../../../hero.json";
import Lottie from "lottie-react";
import CustomTextarea from "@/elements/textarea";
import InfoMark from "@/app/components/infoMark";
import FrameworkIntro from "./frameworkIntro";
import HighlightedTextArea from "../../testResult/textArea";
import * as Tooltip from "@radix-ui/react-tooltip";

interface ModalProps {
  isEditFrameworkModal: boolean;
  setIsEditFrameworkModal: (isEditFrameworkModal: boolean) => void;
  specificSuite: SuiteType;
  specificSuiteId: string;
}

interface LocalFeedbackType extends FeedbackType {
  isNew?: boolean;
  isEdit?: boolean;
  isDelete?: boolean;
  evaluation_status?: string;
  evaluation_status_info?: string;
}

interface UserMetadata {
  showTipsModal?: boolean;
  showStartingUserFlow?: boolean;
  has_viewed_framework?: boolean;
}

const EditFramework: React.FC<ModalProps> = ({
  isEditFrameworkModal,
  setIsEditFrameworkModal,
  specificSuite,
  specificSuiteId,
}) => {
  // Hardcoded user after multi-tenancy removal
  const user = { unsafeMetadata: { has_viewed_framework: true } };
  const {
    setSelectedSuite,
    setDefaultGeneratingMessage,
    setDefaultGeneratingDescription,
    defaultGeneratingMessage,
    defaultGeneratingDescription
  } = useContext(GlobalStateContext) as GlobalStateType;
  const [showIntroModal, setShowIntroModal] = useState(false);
  const {
    frameworkData,
    fetchFramework,
    isFrameworkLoading,
    feedbackData,
    fetchFeedback,
    isFeedbackLoading,
    createFeedback,
    updateFeedback,
    deleteFeedback,
    regenerateFramework
  } = useFramework();

  const { updateSuite } = useUpdateSuite();
  const { fetchSuite } = useSuites(setSelectedSuite);

  const [successCriteria, setSuccessCriteria] = useState<string>(specificSuite?.default_success_criteria || "");
  const [localFeedbackData, setLocalFeedbackData] = useState<LocalFeedbackType[]>(feedbackData.data);
  const [hasMadeChanges, setHasMadeChanges] = useState<boolean>(false);
  const [isGeneratingFramework, setIsGeneratingFramework] = useState<boolean>(specificSuite?.status === "Generating Framework");
  const [isSuiteLoading, setIsSuiteLoading] = useState<boolean>(false);
  const [highlightedFeedbackId, setHighlightedFeedbackId] = useState<string | null>(null);

  const handleUpdateSuccessCriteria = () => {
    // if success criteria changed, update
    if (successCriteria !== specificSuite?.default_success_criteria) {
      updateSuite(specificSuiteId, { default_success_criteria: successCriteria }, false);
    }
  }

  const handleRegenerateFramework = async () => {
    try {
      setIsGeneratingFramework(true);
      setHasMadeChanges(false);

      // Wait for success criteria update to complete
      await handleUpdateSuccessCriteria();

      // Filter out feedback that needs changes
      const feedbackToCreate = localFeedbackData.filter(f => f.isNew);
      const feedbackToUpdate = localFeedbackData.filter(f => f.isEdit && !f.isDelete && !f.isNew);
      const feedbackToDelete = localFeedbackData.filter(f => f.isDelete && !f.isNew);

      // Create all new feedback
      await Promise.all(
        feedbackToCreate.map(feedback =>
          createFeedback(specificSuiteId, feedback.user_comment)
        )
      );

      // Update all edited feedback
      await Promise.all(
        feedbackToUpdate.map(feedback =>
          updateFeedback(specificSuiteId, feedback.id, feedback.user_comment)
        )
      );

      // Delete all removed feedback
      await Promise.all(
        feedbackToDelete.map(feedback =>
          deleteFeedback(specificSuiteId, feedback.id)
        )
      );

      // Only regenerate after all feedback operations are complete
      await regenerateFramework(specificSuiteId);

    } catch (error) {
      console.error("Error regenerating framework:", error);
      setIsGeneratingFramework(false);
    }
  }

  const handleHighlightSnippets = (feedbackId: string) => {
    setHighlightedFeedbackId(highlightedFeedbackId === feedbackId ? null : feedbackId);
  };

  // on load, fetch the framework
  useEffect(() => {
    // fetch the suite and update whether generating framework
    setIsSuiteLoading(true);
    fetchSuite(specificSuiteId).then((data) => {
      specificSuite = data;
      setSuccessCriteria(specificSuite?.default_success_criteria || "");

      setIsSuiteLoading(false);
      if (data.status === "Generating Framework") {
        setIsGeneratingFramework(true);
      } else {
        fetchFramework(specificSuiteId);
        fetchFeedback(specificSuiteId).then((data) => {
          setLocalFeedbackData(data.data);
        });
      }
    });
  }, []);

  // when the suite is regenerating, poll the suite until done
  useEffect(() => {
    if (isGeneratingFramework) {
      const interval = setInterval(() => {
        fetchSuite(specificSuiteId).then((data) => {
          if (data.status === "Ready") {
            // fetch new data
            fetchFramework(specificSuiteId);
            fetchFeedback(specificSuiteId).then((data) => {
              setLocalFeedbackData(data.data);
              setDefaultGeneratingMessage("Framework Generating...");
              setDefaultGeneratingDescription("You can leave this page and check back later, or wait for it to finish.");
            });
            setIsGeneratingFramework(false);
          }
        });
      }, 10_000);
      return () => clearInterval(interval);
    }
  }, [isGeneratingFramework]);

  // Check if user has seen the framework intro
  useEffect(() => {
    if (isEditFrameworkModal && user) {
      const metadata = user.unsafeMetadata as UserMetadata;
      const hasViewedFramework = metadata?.has_viewed_framework || false;
      if (!hasViewedFramework) {
        setShowIntroModal(true);
      }
    }
  }, [isEditFrameworkModal, user]);

  const evalStatusBlock = (status: string, info: string) => {
    return (
      <div className={`border rounded-md px-1 py-0.5 text-black ${status === "Pass" ? "bg-successLight border-success" : "bg-dangerLight border-danger"}`}>
        {status}ed
      </div>
    )
  }

  return (
    <>
      <FrameworkIntro
        isOpen={showIntroModal}
        onClose={() => setShowIntroModal(false)}
      />
      <Dialog.Root open={isEditFrameworkModal} onOpenChange={setIsEditFrameworkModal}>
        <Dialog.Content maxWidth={isGeneratingFramework ? "800px" : "90vw"} maxHeight={isGeneratingFramework ? "600px" : "90vh"} aria-describedby={undefined}>
          <Dialog.Title>
            <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] h-[56px] flex items-center px-5 ">
              <p className=" text-black text-base font-semibold dark:text-white">
                Modify Evaluation Framework for {specificSuite?.name}
              </p>
            </div>
          </Dialog.Title>

          {!isGeneratingFramework ? (
            <div className="flex flex-row max-h-[70vh]">
              <div className="w-full flex flex-col ml-4 mb-4">
                <div className="flex flex-col pb-4">
                  <div className="text-base font-semibold mb-2 flex items-center gap-2">
                    <p>
                      Success Criteria
                    </p>
                    <InfoMark info="Describe the steps to take when determining if an Evaluation Passes or Fails." />
                  </div>
                  <CustomTextarea
                    onChange={(e) => {
                      setSuccessCriteria(e);
                      setHasMadeChanges(true);
                    }}
                    value={successCriteria}
                    className={`w-full px-2 py-1.5 border border-[#d0d0d0] rounded-md font-normal text-xs overflow-y-auto resize-none focus:outline-none`}
                    placeholder="Enter your Success Criteria here..."
                    minRows={3}
                    maxRows={10}
                  />
                </div>

                <div className="text-base font-semibold mb-2 flex items-center gap-2">
                  <p>
                    Feedback
                  </p>
                  <InfoMark info="Provide feedback on the generated Framework, then regenerate to apply the changes." />
                </div>

                <div className="border border-[#d0d0d0] rounded-md p-2 flex flex-col gap-2 flex-grow overflow-y-auto max-h-[calc(70vh-200px)]" id="feedback-container">
                  {isFeedbackLoading || isSuiteLoading ? (
                    <div className="flex flex-col gap-2">
                      <Skeleton className="w-full h-16" />
                      <Skeleton className="w-full h-16" />
                      <Skeleton className="w-full h-16" />
                    </div>
                  ) : (
                    localFeedbackData.map((feedback: LocalFeedbackType, index: number) => (
                      !feedback.isDelete && (
                        <div key={feedback.id} className={`flex flex-row ${index < localFeedbackData.length - 1 ? 'border-b border-[#d0d0d0]' : ''} pt-2 gap-2`}>
                          <div className="flex flex-col gap-2 w-full">
                            <div className="flex flex-row justify-between text-xs mx-1">
                              <p className="text-xs">{moment.utc(feedback.created_at).local().format("MMM D, YYYY h:mm A")}</p>
                              <UserHover user_id={feedback.created_by} border={false} />
                            </div>
                            {feedback.evaluation_status && feedback.evaluation_status_info ? (
                              <div className="flex flex-col gap-2">
                                <div className="text-xs flex items-center gap-1 bg-[#f0f0f0] dark:bg-[#434447] py-1 px-2 rounded-md w-fit">
                                  Feedback on {
                                    feedback.evaluation_id ? (
                                      <a
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        href={`/app/tests?view_test_run=true&test_run_id=${feedback.test_run_id}&variant_run_id=${feedback.variant_run_id}&evaluation_id=${feedback.evaluation_id}`}
                                        className="text-[#388AEB] hover:underline"
                                      >
                                        Evaluation
                                      </a>
                                    ) : (
                                      "Evaluation"
                                    )
                                  } that
                                  {evalStatusBlock(feedback.evaluation_status, feedback.evaluation_status_info)}
                                  when it should have
                                  {evalStatusBlock(feedback.evaluation_status === "Pass" ? "Fail" : "Pass", feedback.evaluation_status_info)}
                                </div>
                                <CustomTextarea
                                  value={feedback.user_comment}
                                  onChange={(e) => {
                                    setLocalFeedbackData(localFeedbackData.map((f) => f.id === feedback.id ? { ...f, user_comment: e, isEdit: true } : f));
                                    setHasMadeChanges(true);
                                  }}
                                  placeholder="Enter your Feedback here..."
                                  className="w-full font-normal text-xs overflow-y-auto"
                                  minRows={3}
                                  maxRows={5}
                                />
                              </div>
                            ) : (
                              <CustomTextarea
                                value={feedback.user_comment}
                                onChange={(e) => {
                                  setLocalFeedbackData(localFeedbackData.map((f) => f.id === feedback.id ? { ...f, user_comment: e, isEdit: true } : f));
                                  setHasMadeChanges(true);
                                }}
                                placeholder="Enter your Feedback here..."
                                className="w-full font-normal text-xs overflow-y-auto"
                                minRows={3}
                                maxRows={5}
                              />
                            )}
                          </div>
                          <div className="mt-auto mb-2 flex flex-col gap-2">
                            {!feedback.isNew && (
                              <Tooltip.Provider skipDelayDuration={100}>
                                <Tooltip.Root delayDuration={100}>
                                  <Tooltip.Trigger asChild>
                                    <button
                                      className={`border border-[#d0d0d0] rounded-lg p-1.5 text-black/50 hover:text-[#388AEB] hover:border-[#388AEB] hover:bg-[#D6E6F7] dark:border-white/20 dark:text-white/50 dark:hover:text-[#D6E6F7] dark:hover:bg-[#388AEB] dark:hover:border-[#D6E6F7] transition-all duration-200 ${highlightedFeedbackId === feedback.id ? 'text-[#388AEB] border-[#388AEB] bg-[#D6E6F7] dark:text-[#D6E6F7] dark:bg-[#388AEB] dark:border-[#D6E6F7]' : ''}`}
                                      onClick={() => handleHighlightSnippets(feedback.id)}
                                    >
                                      <Search size={14} />
                                    </button>
                                  </Tooltip.Trigger>
                                  <Tooltip.Content className={`TooltipContent`} sideOffset={5}>
                                    <p className={`text-white`}>
                                      Show relevant excerpts from Framework
                                    </p>
                                  </Tooltip.Content>
                                </Tooltip.Root>
                              </Tooltip.Provider>
                            )}
                            <Tooltip.Provider skipDelayDuration={100}>
                              <Tooltip.Root delayDuration={100}>
                                <Tooltip.Trigger asChild>
                                  <button
                                    className={`border border-[#d0d0d0] rounded-lg p-1.5 text-black/50 hover:text-danger hover:border-danger hover:bg-dangerLight dark:border-white/20 dark:text-white/50 dark:hover:text-dangerLight dark:hover:bg-danger dark:hover:border-dangerLight transition-all duration-200`}
                                    onClick={() => {
                                      setLocalFeedbackData(localFeedbackData.map((f) => f.id === feedback.id ? { ...f, isDelete: true } : f));
                                      setHasMadeChanges(true);
                                    }}
                                  >
                                    <Trash size={14} />
                                  </button>
                                </Tooltip.Trigger>
                                <Tooltip.Content className={`TooltipContent`} sideOffset={5}>
                                  <p className={`text-white`}>
                                    Delete Feedback
                                  </p>
                                </Tooltip.Content>
                              </Tooltip.Root>
                            </Tooltip.Provider>
                          </div>
                        </div>
                      )
                    ))
                  )}
                </div>

                <div className="mt-auto w-full">
                  <CustomButton
                    onClick={() => {
                      setLocalFeedbackData([...localFeedbackData, {
                        id: "",
                        suite_id: specificSuiteId,
                        user_comment: "",
                        created_at: moment().format("YYYY-MM-DD HH:mm:ss"),
                        created_by: "",
                        last_updated_at: moment().format("YYYY-MM-DD HH:mm:ss"),
                        last_updated_by: "",
                        isNew: true,
                      }]);
                      setHasMadeChanges(true);
                      // Scroll to the bottom of the feedback container after adding a new item
                      setTimeout(() => {
                        const container = document.getElementById('feedback-container');
                        if (container) {
                          container.scrollTop = container.scrollHeight;
                        }
                      }, 0);
                    }}
                    color="gray"
                    variant="outline"
                    className="w-full my-2"
                    svgIcon={<Plus className="w-4 h-4" />}
                  >
                    Add New Feedback to Framework
                  </CustomButton>

                  <CustomButton
                    onClick={handleRegenerateFramework}
                    color="blue"
                    variant="solid"
                    isPrimary
                    className="w-full"
                    disabled={!hasMadeChanges}
                  >
                    {hasMadeChanges ? "Regenerate Framework" : "Framework is up to date"}
                  </CustomButton>
                </div>
              </div>
              <div className="w-full flex flex-col mx-4 mb-4">
                <div className="text-base justify-between pb-2 flex items-center">
                  <div className="flex flex-row items-center gap-2 font-semibold ">
                    <p>
                      Evaluation Framework
                    </p>
                    <InfoMark info="The generated Framework used when determining if an Evaluation Passes or Fails. Provide feedback or modify the Success Criteria and regenerate to apply the changes." />
                  </div>
                  {isFrameworkLoading || isSuiteLoading ? (
                    <div className="text-xs font-light">
                      <Skeleton className="w-32 h-4" />
                    </div>
                  ) : (
                    <div className="text-xs font-light">
                      Last updated {moment.utc(frameworkData.last_updated_at).local().format("MMM D, YYYY h:mm A")} by <UserHover user_id={frameworkData.last_updated_by} border={false} />
                    </div>
                  )}
                </div>
                <div className="w-full max-h-[70vh] overflow-y-auto border p-4 rounded-md bg-[#fdfcfa] dark:bg-[#2a2d30] border-[#d0d0d0]">
                  {isFrameworkLoading || isSuiteLoading ? (
                    <div className="flex flex-col gap-2">
                      <Skeleton className="w-full h-16" />
                      <div className="flex flex-col gap-2 pt-4">
                        <Skeleton className="w-full h-32" />
                        <Skeleton className="w-full h-32" />
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2">
                      <div className="text-sm pb-2">
                        <HighlightedTextArea
                          overrideColor={"#D6E6F7"}
                          hideBorder={true}
                          isBaseline={false}
                          content={frameworkData.content}
                          snippets={highlightedFeedbackId ? localFeedbackData.find(f => f.id === highlightedFeedbackId)?.framework_snippets?.map(snippet => ({
                            text_snippet: snippet,
                          })) || [] : []}
                        />
                      </div>
                      <div className="flex flex-col gap-4">
                        {frameworkData.steps.map((step: FrameworkStepType, index: number) => (
                          <div key={index} className="border border-[#f0eeef] dark:border-[#4a4c4f] rounded-md p-4 flex flex-col bg-white dark:bg-black">
                            <p className="font-semibold pb-2 text-md">{`${index + 1}. ${step.step_name}`}</p>
                            <p className="text-sm">
                              <HighlightedTextArea
                                overrideColor={"#D6E6F7"}
                                hideBorder={true}
                                isBaseline={false}
                                content={step.instructions}
                                snippets={highlightedFeedbackId ? localFeedbackData.find(f => f.id === highlightedFeedbackId)?.framework_snippets?.map(snippet => ({
                                  text_snippet: snippet,
                                })) || [] : []}
                              />
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center">
              <div className="text-center pt-2 flex flex-col gap-1 items-center">
                <p className="text-base font-semibold">
                  {defaultGeneratingMessage}
                </p>
                <p className="text-sm">
                  {defaultGeneratingDescription}
                </p>
              </div>
              <div className="lottie-wrapper max-w-lg w-full rounded-md">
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
          )}

          <div className="border-t border-[#f5f5f5] flex p-3 items-center">
            <div className="w-full">
              {hasMadeChanges && (
                <div className="text-sm text-danger">
                  Regenerate Framework to apply changes made to the Success Criteria and/or Feedback.
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 w-full">
              <Dialog.Close>
                <CustomButton
                  onClick={() => { }}
                  color="gray"
                  variant="outline"
                >
                  Done
                </CustomButton>
              </Dialog.Close>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </>
  )
}

export default EditFramework;
