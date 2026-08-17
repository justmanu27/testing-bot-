import { Dialog } from "@radix-ui/themes";
import { GlobalStateType, SuiteType, ListAllSuiteBaselines } from "../../../../../utils/typesInterface";
import { useContext, useEffect, useState } from "react";
import CustomButton from "../../../../../elements/button";
import { Bot, ChevronDown, Trash, User } from "lucide-react";
import { GlobalStateContext } from "@/globalState";
import useSuites from "@/hooks/useSuites";
import CustomTextarea from "../../../../../elements/textarea";
import * as Accordion from "@radix-ui/react-accordion";
import moment from "moment";
import useBaseline from "@/hooks/useBaseline";
import useDeleteBaseline from "@/hooks/useDeleteBaseline";
import Skeleton from "react-loading-skeleton";

interface ModalProps {
  isViewAllBaselinesModal: boolean;
  setIsViewAllBaselinesModal: (isViewAllBaselinesModal: boolean) => void;
  specificSuite: SuiteType;
}

// Type for tracking edited messages
interface EditedMessage {
  testIndex: number;
  baselineIndex: number;
  messageIndex: number;
  content: string;
}

const ViewAllBaselines: React.FC<ModalProps> = ({
  isViewAllBaselinesModal,
  setIsViewAllBaselinesModal,
  specificSuite,
}) => {
  const { setSelectedSuite, selectedSuite } = useContext(GlobalStateContext) as GlobalStateType;
  const { fetchAllSuiteBaselines, isSuiteBaselinesLoading } = useSuites(setSelectedSuite, selectedSuite?.id);
  const { modifyBaseline } = useBaseline();
  const { deleteBaseline } = useDeleteBaseline();

  const [allSuiteBaselines, setAllSuiteBaselines] = useState<ListAllSuiteBaselines | null>(null);
  const [editedMessages, setEditedMessages] = useState<Record<string, string>>({});
  const [deletedBaselineIds, setDeletedBaselineIds] = useState<string[]>([]);
  const [isEditSettings, setIsEditSettings] = useState<boolean>(false);

  useEffect(() => {
    fetchAllSuiteBaselines(specificSuite?.id).then((data) => {
      if (data) {
        setAllSuiteBaselines(data);
        setEditedMessages({});
        setDeletedBaselineIds([]);
        setIsEditSettings(false);
      }
    });
  }, [specificSuite?.id]);

  const getMessageKey = (testIndex: number, baselineIndex: number, messageIndex: number) => {
    return `${testIndex}_${baselineIndex}_${messageIndex}`;
  };

  const getMessageContent = (testIndex: number, baselineIndex: number, messageIndex: number, originalContent: string) => {
    const key = getMessageKey(testIndex, baselineIndex, messageIndex);
    return editedMessages[key] !== undefined ? editedMessages[key] : originalContent;
  };

  const handleMessageChange = (testIndex: number, baselineIndex: number, messageIndex: number, newContent: string) => {
    const key = getMessageKey(testIndex, baselineIndex, messageIndex);
    const originalMessage = allSuiteBaselines?.data[testIndex]?.baselines[baselineIndex]?.conversation_json?.messages[messageIndex];

    if (!originalMessage) return;

    // Only store the changes if different from original
    if (originalMessage.content === newContent) {
      // If content is back to original, remove from edited messages
      const updatedEdits = { ...editedMessages };
      delete updatedEdits[key];
      setEditedMessages(updatedEdits);
    } else {
      setEditedMessages({
        ...editedMessages,
        [key]: newContent
      });
    }

    // Set edit flag if we have any edited messages
    setIsEditSettings(Object.keys(editedMessages).length > 0 ||
      originalMessage.content !== newContent ||
      deletedBaselineIds.length > 0);
  };

  const handleDeleteBaseline = (baselineId: string) => {
    if (!baselineId) return;

    setDeletedBaselineIds(prev => [...prev, baselineId]);
    setIsEditSettings(true);
  };

  const handleSaveChanges = async () => {
    if (!allSuiteBaselines) return;

    // Group edits by baseline
    const editsByBaseline: Record<string, { testIndex: number, baselineIndex: number, baselineId: string, updates: Record<number, string> }> = {};

    // Process all edited messages and group them by baseline
    Object.keys(editedMessages).forEach(key => {
      const [testIndex, baselineIndex, messageIndex] = key.split('_').map(Number);
      const baseline = allSuiteBaselines.data[testIndex]?.baselines[baselineIndex];

      if (!baseline || !baseline.id) return;

      if (!editsByBaseline[baseline.id]) {
        editsByBaseline[baseline.id] = {
          testIndex,
          baselineIndex,
          baselineId: baseline.id,
          updates: {}
        };
      }

      editsByBaseline[baseline.id].updates[messageIndex] = editedMessages[key];
    });

    // Process each baseline that has edits
    const savePromises = Object.values(editsByBaseline).map(({ testIndex, baselineIndex, baselineId, updates }) => {
      const baseline = allSuiteBaselines.data[testIndex]?.baselines[baselineIndex];
      if (!baseline) return null;

      // Create a deep copy of the conversation JSON
      const updatedConversation = JSON.parse(JSON.stringify(baseline.conversation_json));

      // Apply all message updates
      Object.entries(updates).forEach(([messageIndex, content]) => {
        updatedConversation.messages[Number(messageIndex)].content = content;
      });

      // Call the modifyBaseline hook with the correct arguments
      return modifyBaseline(baselineId, baseline.name, updatedConversation);
    }).filter(Boolean);

    // Process each deleted baseline
    const deletePromises = deletedBaselineIds.map(baselineId => {
      return deleteBaseline(baselineId);
    });

    // Wait for all operations to complete
    await Promise.all([...savePromises, ...deletePromises]);
  };

  const isBaselineDeleted = (baselineId: string) => {
    return deletedBaselineIds.includes(baselineId);
  };

  return (
    <Dialog.Root open={isViewAllBaselinesModal} onOpenChange={setIsViewAllBaselinesModal}>
      <Dialog.Content maxWidth="90vw" maxHeight="90vh" aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] h-[56px] flex items-center px-5 ">
            <p className=" text-black text-base font-semibold dark:text-white">
              View All Baselines for {specificSuite?.name}
            </p>
          </div>
        </Dialog.Title>
        <div className="px-5 pt-2 pb-7 max-h-[70vh] overflow-y-auto flex flex-col gap-2">
          {isSuiteBaselinesLoading ? (
            <div className="flex flex-col gap-4">
              <Skeleton className="w-full h-80" />
            </div>
          ) : (
            allSuiteBaselines?.data?.map((test, testIndex) => (
              <Accordion.Root
                className=""
                type="multiple"
                defaultValue={[]}
                key={test.test_id}
              >
                <Accordion.Item
                  value={test.test_id}
                  className="w-full border border-[#d0d0d0] rounded-lg"
                >
                  <Accordion.Trigger className="w-full group py-3 px-4">
                    <div className="flex flex-row justify-between w-full items-center">
                      <div className="flex items-center">
                        <ChevronDown
                          size={16}
                          className="mr-2 opacity-50 group-hover:opacity-100 transition-all duration-300 group-data-[state=open]:rotate-180"
                        />
                        <span className="text-black font-normal text-sm ml-2">
                          {test.test_name.length > 140 ? `${test.test_name.slice(0, 140)}...` : test.test_name}
                        </span>
                      </div>
                    </div>
                  </Accordion.Trigger>
                  <Accordion.Content
                    className="AccordionContent bg-[#FDFCFA] dark:bg-[#212427]"
                  >
                    {test.baselines.map((baseline, baselineIndex) => (
                      !isBaselineDeleted(baseline.id) && (
                        <div className="flex flex-col py-4 border-t border-[#d0d0d0] px-4" key={baseline.id || baselineIndex}>
                          <div className="font-semibold text-sm mb-6 flex flex-row justify-between">
                            <span>
                              {baseline.name}
                            </span>
                            <span className="text-black/50 font-normal text-sm ml-2">
                              Last updated on {moment.utc(baseline.last_updated_at).local().format("MMM D, h:mm A")}
                            </span>
                          </div>
                          {baseline?.conversation_json?.messages.map((message: { role: string; content: string }, messageIndex: number) => (
                            <div key={messageIndex} className="w-full">
                              {message.role === "user" && (
                                <>
                                  <div className="flex items-end gap-2 mb-6 w-full">
                                    <div className="flex items-center bg-[#388aeb] rounded-full mb-1">
                                      <User size={32} color="white" className="p-1" />
                                    </div>
                                    <CustomTextarea
                                      className="w-full text-sm"
                                      minRows={1}
                                      value={getMessageContent(testIndex, baselineIndex, messageIndex, message.content)}
                                      onChange={(e) => {
                                        handleMessageChange(testIndex, baselineIndex, messageIndex, e);
                                      }}
                                    />
                                  </div>
                                </>
                              )}
                              {message.role === "bot" && (
                                <div className="flex items-end gap-2 mb-6 w-full">
                                  <div className="flex items-center bg-[#f6f5f3] border border-[#d9d9d9] rounded-full  mb-1">
                                    <Bot size={32} color="gray" className="p-1" />
                                  </div>
                                  <CustomTextarea
                                    className="w-full text-sm"
                                    value={getMessageContent(testIndex, baselineIndex, messageIndex, message.content)}
                                    onChange={(e) => {
                                      handleMessageChange(testIndex, baselineIndex, messageIndex, e);
                                    }}
                                  />
                                </div>
                              )}
                            </div>
                          ))}
                          <div className="flex space-x-4">
                            <CustomButton
                              variant="outline"
                              color="red"
                              svgIcon={<Trash size={17} />}
                              isDanger
                              onClick={() => handleDeleteBaseline(baseline.id)}
                            >
                              {`Delete ${baseline.name?.length && baseline.name?.length > 60 ? `${baseline.name.slice(0, 60)}...` : baseline.name}`}
                            </CustomButton>
                          </div>
                        </div>
                      )
                    ))}
                  </Accordion.Content>
                </Accordion.Item>
              </Accordion.Root>
            )))}
        </div>

        <div className="border-t border-[#f5f5f5] flex p-3 items-center">
          <div className="mr-auto ml-2">
            {isEditSettings && (
              <p className="text-danger font-light text-sm font-normal">
                You have unsaved changes.
              </p>
            )}
          </div>
          <div className="flex justify-end gap-3">
            <Dialog.Close>
              <CustomButton
                onClick={() => setIsViewAllBaselinesModal(false)}
                variant="outline"
                color="gray"
              >
                Cancel
              </CustomButton>
            </Dialog.Close>
            <Dialog.Close>
              <CustomButton
                onClick={handleSaveChanges}
                color="blue"
                variant="solid"
                isPrimary
                disabled={!isEditSettings}
              >
                Save Changes
              </CustomButton>
            </Dialog.Close>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Root >
  )
}

export default ViewAllBaselines;
