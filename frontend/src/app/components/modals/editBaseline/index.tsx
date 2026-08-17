import { Dialog } from "@radix-ui/themes";
import React, { useState, useEffect, useContext } from "react";
import CustomButton from "../../../../elements/button";
import { Bot, Pencil, Trash, User } from "lucide-react";
import { BaselineType, GlobalStateType } from "../../../../utils/typesInterface";
import "react-loading-skeleton/dist/skeleton.css";
import DeleteModal from "../deleteModal";
import useDeleteBaseline from "../../../../hooks/useDeleteBaseline";
import useBaseline from "../../../../hooks/useBaseline";
import { GlobalStateContext } from "../../../../globalState";

interface ModalProps {
  isEditBaselineModal: boolean;
  setIsEditBaselineModal: (isEditBaselineModal: boolean) => void;
}

const EditBaselineModal: React.FC<ModalProps> = ({
  isEditBaselineModal,
  setIsEditBaselineModal,
}: ModalProps) => {
  const [isEditBaseline, setIsEditBaseline] = useState<boolean>(false);
  const [localBaseline, setLocalBaseline] = useState<BaselineType | null>(null);
  const [isEditName, setIsEditName] = useState<boolean>(false);
  const [isDeleteBaseline, setIsDeleteBaseline] = useState<boolean>(false);

  const { deleteBaseline } = useDeleteBaseline();
  const { modifyBaseline } = useBaseline();
  const { baselines, deleteBaselineData, setBaselines, selectedBaselineId } = useContext(GlobalStateContext) as GlobalStateType;

  // Update the helper function
  const adjustTextareaHeight = (element: HTMLTextAreaElement) => {
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
    element.style.overflow = 'hidden'; // Prevent scrollbars
  };

  const handleSaveChanges = () => {
    if (!localBaseline || !localBaseline.conversation_json) return;
    modifyBaseline(localBaseline.id, localBaseline.name, localBaseline.conversation_json);
    setBaselines(baselines.map((baseline) => baseline.id === localBaseline.id ? localBaseline : baseline));
  }

  useEffect(() => {
    if (!selectedBaselineId) return;
    // set the local baseline to the baselines that have the same id as the selected baseline id
    setLocalBaseline(baselines.find((baseline) => baseline.id === selectedBaselineId) || null);
  }, []);

  return (
    <div>
      <Dialog.Root open={isEditBaselineModal} onOpenChange={setIsEditBaselineModal}>
        <Dialog.Content maxHeight="90vh" maxWidth="60vw" aria-describedby={undefined}>
          <Dialog.Title>
            <div className="pt-4 pb-2 px-6 flex items-center">
              {isEditName ? (
                <div className="flex items-center">
                  <input
                    type="text"
                    name="name"
                    value={localBaseline?.name}
                    onChange={(e) => {
                      if (!localBaseline) return;
                      setLocalBaseline({
                        ...localBaseline,
                        name: e.target.value,
                        id: localBaseline.id
                      });
                      setIsEditBaseline(true);
                    }}
                    className="w-[33vw] p-1 text-black dark:text-white font-semibold text-base focus:outline-[#d9d9d9]/50 focus:ring-0"
                    onBlur={() => setIsEditName(false)}
                    autoFocus
                  />
                </div>
              ) : (
                <div className="flex items-center">
                  <p className="p-1 text-black dark:text-white text-base font-normal font-semibold">
                    {localBaseline?.name?.length && localBaseline?.name?.length > 60 ? `${localBaseline.name.slice(0, 60)}...` : localBaseline?.name}
                  </p>
                  <Pencil size={14} className="ml-2 mb-1 cursor-pointer opacity-50 hover:opacity-100 transition-opacity duration-200" onClick={() => setIsEditName(true)} />
                </div>
              )}
            </div>
          </Dialog.Title>

          <div className="px-5 pt-2 pb-7 max-h-[70vh] overflow-y-auto">
            <div className="rounded-lg border border-[#f0f0f0] py-4 px-4 flex flex-col">
              {localBaseline?.conversation_json?.messages.map((message: { role: string; content: string }, index: number) => (
                <div key={index} className="">
                  {message.role === "user" && (
                    <>
                      <div className="flex items-end gap-2 mb-6">
                        <div className="flex items-center bg-[#388aeb] rounded-full">
                          <User size={32} color="white" className="p-1" />
                        </div>
                        <textarea
                          className="text-sm p-2 w-full focus:outline-none focus:ring-0 border border-[#d9d9d9] hover:border-[#d9d9d9] rounded-lg resize-none overflow-hidden"
                          name="prompt"
                          value={message.content}
                          onChange={(e) => {
                            const updatedMessages = [...localBaseline.conversation_json?.messages || []];
                            updatedMessages[index].content = e.target.value;
                            setLocalBaseline({
                              ...localBaseline,
                              conversation_json: {
                                ...localBaseline.conversation_json,
                                messages: updatedMessages
                              }
                            });
                            setIsEditBaseline(true);
                            adjustTextareaHeight(e.target);
                          }}
                          onFocus={(e) => adjustTextareaHeight(e.target)}
                          ref={(ref) => {
                            if (ref) adjustTextareaHeight(ref);
                          }}
                          style={{ minHeight: '32px', overflow: 'hidden' }}
                        />
                      </div>
                    </>
                  )}
                  {message.role === "bot" && (
                    <div className="flex items-end gap-2 mb-6">
                      <div className="flex items-center bg-[#f6f5f3] border border-[#d9d9d9] rounded-full">
                        <Bot size={32} color="gray" className="p-1" />
                      </div>
                      <textarea
                        className="text-sm p-2 w-full focus:outline-none focus:ring-0 border border-[#d9d9d9] hover:border-[#d9d9d9] rounded-lg resize-none overflow-hidden"
                        name="prompt"
                        value={message.content}
                        onChange={(e) => {
                          const updatedMessages = [...localBaseline.conversation_json?.messages || []];
                          updatedMessages[index].content = e.target.value;
                          setLocalBaseline({
                            ...localBaseline,
                            conversation_json: {
                              ...localBaseline.conversation_json,
                              messages: updatedMessages
                            }
                          });
                          setIsEditBaseline(true);
                          adjustTextareaHeight(e.target);
                        }}
                        onFocus={(e) => adjustTextareaHeight(e.target)}
                        ref={(ref) => {
                          if (ref) adjustTextareaHeight(ref);
                        }}
                        style={{ minHeight: '32px', overflow: 'hidden' }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-6 flex space-x-4">
              <CustomButton
                variant="outline"
                color="red"
                svgIcon={<Trash size={17} />}
                isDanger
                onClick={() => {
                  setIsDeleteBaseline(true);
                }}
              >
                {`Delete ${localBaseline?.name?.length && localBaseline?.name?.length > 60 ? `${localBaseline.name.slice(0, 60)}...` : localBaseline?.name}`}
              </CustomButton>
            </div>
          </div>

          <div className="border-t border-[#f5f5f5] flex p-3 items-center">
            <div className="mr-auto ml-2">
              {isEditBaseline && (
                <p className="text-danger font-light text-sm font-normal">
                  You have unsaved changes.
                </p>
              )}
            </div>
            <div className="flex justify-end gap-3">
              <Dialog.Close>
                <CustomButton
                  onClick={() => { }}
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
                >
                  Save Changes
                </CustomButton>
              </Dialog.Close>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Root>

      {isDeleteBaseline && (
        <DeleteModal
          onClick={() => {
            if (localBaseline) {
              deleteBaseline(localBaseline?.id);
              deleteBaselineData(localBaseline?.id);
              setIsDeleteBaseline(false);
              setIsEditBaselineModal(false);
            }
          }}
          description={`Are you sure you want to delete the "${localBaseline?.name}" Baseline? This action can not be undone.`}
          isDeleteModal={isDeleteBaseline}
          setIsDeleteModal={setIsDeleteBaseline}
          title={`Delete "${localBaseline?.name}" Baseline`}
        />
      )}
    </div>
  );
};

export default EditBaselineModal;
