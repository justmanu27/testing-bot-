import { Dialog } from "@radix-ui/themes";
import React, { useRef } from "react";
import CustomButton from "../../../../../elements/button";
import { Bot, User, MousePointerClick, Trash, ChevronsUpDown } from "lucide-react";
import "react-loading-skeleton/dist/skeleton.css";
import { languages } from "../../../../../utils/languages";
import SearchSelect from "../../../searchSelect";


import { VariantType, ReplayEvent } from "../../../../../utils/typesInterface";

interface VariantVisualizerProps {
  selectedVariant: VariantType;
  setSelectedVariant: (selectedVariant: VariantType) => void;
  existingVariants: VariantType[];
  setIsEditVariant: (isEditVariant: boolean) => void;
  modifiedVariantIds: string[];
  setModifiedVariantIds: (modifiedVariantIds: string[]) => void;
  handleDeleteVariant: () => void;
}

const ChatVariantVisualizer: React.FC<VariantVisualizerProps> = ({
  selectedVariant,
  setSelectedVariant,
  existingVariants,
  setIsEditVariant,
  modifiedVariantIds,
  setModifiedVariantIds,
  handleDeleteVariant
}) => {
  return (
    <div className="rounded-lg border border-[#f0f0f0] py-4 px-4 flex flex-col">
      {selectedVariant.replay_json?.events.map((event: ReplayEvent, index: number) => (
        <div key={index} className="">
          {event.type === "keyup" && (
            <>
              <div className="flex items-center gap-2 mb-6">
                <div className="flex items-center bg-[#388aeb] rounded-full">
                  <User size={32} color="white" className="p-1" />
                </div>
                <input
                  className="text-sm py-1 px-2 w-full focus:outline-none focus:ring-0 border border-[#d9d9d9] hover:border-[#d9d9d9] rounded-lg"
                  type="text"
                  name="prompt"
                  value={event.content}
                  onChange={(e) => {
                    setIsEditVariant(true);
                    if (!modifiedVariantIds.includes(selectedVariant.id)) {
                      setModifiedVariantIds([...modifiedVariantIds, selectedVariant.id]);
                    }

                    const updatedEvents = [...(selectedVariant.replay_json?.events || [])];
                    updatedEvents[index].content = e.target.value;
                    setSelectedVariant({
                      ...selectedVariant,
                      replay_json: {
                        ...selectedVariant.replay_json!,
                        events: updatedEvents
                      }
                    });
                  }}
                />
                {selectedVariant.id === existingVariants[0].id && (
                  <CustomButton
                    className="!min-w-[40px]"
                    variant="outline"
                    color="red"
                    svgIcon={<Trash size={16} />}
                    isDanger
                    onClick={() => {
                      setIsEditVariant(true);
                      if (!modifiedVariantIds.includes(selectedVariant.id)) {
                        setModifiedVariantIds([...modifiedVariantIds, selectedVariant.id]);
                      }

                      const updatedEvents = (selectedVariant.replay_json?.events || []).filter((_: ReplayEvent, i: number) => {
                        // skip the current event
                        if (i === index) return false;
                        // skip the next event if it is a keydown and matches the content of the current event
                        if (i === index + 1 && selectedVariant.replay_json?.events[i].type === "keydown" && selectedVariant.replay_json?.events[i].content === event.content) return false;
                        return true;
                      });

                      setSelectedVariant({
                        ...selectedVariant,
                        replay_json: {
                          ...selectedVariant.replay_json!,
                          events: updatedEvents
                        }
                      });
                    }}
                  />
                )}
              </div>
              <div className="flex items-center gap-2 mb-6">
                <div className="flex items-center bg-[#f6f5f3] border border-[#d9d9d9] rounded-full">
                  <Bot size={32} color="gray" className="p-1" />
                </div>
                <div className="border border-[#d9d9d9] bg-[#f0f0f0] dark:border-[#434447] rounded-full py-1 px-3 text-xs bg-white text-black dark:bg-black dark:text-white">
                  . . .
                </div>
              </div>
            </>
          )}
          {event.type === "click" && (
            <div className="flex items-center gap-2 mb-6">
              <div className="flex items-center bg-[#388aeb] rounded-full">
                <User size={32} color="white" className="p-1" />
              </div>
              <div className="flex items-center border border-[#d9d9d9] bg-[#f0f0f0] dark:border-[#434447] rounded-full py-1 px-2 text-xs bg-white text-black dark:bg-black dark:text-white">
                <MousePointerClick size={16} color="gray" />
                <p className="mx-1">
                  mouse click
                </p>
              </div>
              {selectedVariant.id === existingVariants[0].id && (
                <CustomButton
                  className="!min-w-[40px] ml-auto"
                  variant="outline"
                  color="red"
                  svgIcon={<Trash size={16} />}
                  isDanger
                  onClick={() => {
                    setIsEditVariant(true);
                    if (!modifiedVariantIds.includes(selectedVariant.id)) {
                      setModifiedVariantIds([...modifiedVariantIds, selectedVariant.id]);
                    }

                    const updatedEvents = (selectedVariant.replay_json?.events || []).filter((_: ReplayEvent, i: number) => i !== index);
                    setSelectedVariant({
                      ...selectedVariant,
                      replay_json: {
                        ...selectedVariant.replay_json!,
                        events: updatedEvents
                      }
                    });
                  }}
                />
              )}
            </div>
          )}
        </div>
      ))}
      {existingVariants.length > 1 && (
        <div className="flex space-x-4">
          <CustomButton
            variant="outline"
            color="red"
            svgIcon={<Trash size={17} />}
            isDanger
            onClick={handleDeleteVariant}
          >
            {`Delete this Variant`}
          </CustomButton>
        </div>
      )}
    </div>
  );
}


interface CreateNewChatVariantsModalProps {
  isCreatingNewVariants: boolean;
  setIsCreatingNewVariants: (isCreatingNewVariants: boolean) => void;
  selectedTestName: string;
  variantCreationCount: number;
  setVariantCreationCount: (variantCreationCount: number) => void;
  variantCreationLanguage: string | null;
  setVariantCreationLanguage: (variantCreationLanguage: string | null) => void;
  variantCreationCustomization: string;
  setVariantCreationCustomization: (variantCreationCustomization: string) => void;
  handleCreateVariants: () => void;
}

const CreateNewChatVariantsModal: React.FC<CreateNewChatVariantsModalProps> = ({
  isCreatingNewVariants,
  setIsCreatingNewVariants,
  selectedTestName,
  variantCreationCount,
  setVariantCreationCount,
  variantCreationLanguage,
  setVariantCreationLanguage,
  variantCreationCustomization,
  setVariantCreationCustomization,
  handleCreateVariants
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  return (
    <Dialog.Root open={isCreatingNewVariants} onOpenChange={setIsCreatingNewVariants}>
      <Dialog.Content maxWidth="40vw" aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] h-[56px] flex items-center px-5 ">
            <p className=" text-black text-base font-semibold dark:text-white">
              Add Variants to {selectedTestName?.length && selectedTestName.length > 60 ? selectedTestName.slice(0, 60) + "..." : selectedTestName}
            </p>
          </div>
        </Dialog.Title>

        <div className="px-5 pt-2 pb-7">
          <div className="flex flex-col w-full mb-5">
            <label className="block font-poppins text-sm font-normal mb-2">
              Number of Variants to Create
            </label>
            <input
              type="number"
              placeholder="ie: 10"
              className="w-1/2 px-1.5 py-1 border border-[#d9d9d9] rounded-lg text-sm font-light focus:outline-none focus:border-[#d9d9d9]"
              onChange={(e) => setVariantCreationCount(parseInt(e.target.value))}
              value={variantCreationCount}
            />
          </div>

          <div className="flex flex-col mb-5">
            <label className="block font-poppins text-sm font-normal mb-2">
              Language of New Variants
            </label>
            <SearchSelect
              label={variantCreationLanguage || "Select Language"}
              icon={<ChevronsUpDown size={14} />}
              allItems={languages}
              selectedItems={variantCreationLanguage ? [variantCreationLanguage] : []}
              onSelect={(value) => setVariantCreationLanguage(value)}
            />
          </div>
          <div className="flex flex-col">
            <label className="block font-poppins text-sm font-normal mb-2">
              Custom instructions when generating Variants (Optional):
            </label>
            <textarea
              ref={textareaRef}
              onChange={(e) => setVariantCreationCustomization(e.target.value)}
              value={variantCreationCustomization}
              className="w-full p-2 pb-3 border border-[#d0d0d0] rounded-md font-light text-sm overflow-hidden resize-none focus:outline-none focus:border-[#d9d9d9]"
              placeholder="ie: don't change any names or proper nouns."
              rows={2}
            />
          </div>
          <div className="flex justify-center mt-8">
            <Dialog.Close>
              <CustomButton
                onClick={handleCreateVariants}
                color="blue"
                variant="solid"
                isPrimary
                disabled={!variantCreationCount || variantCreationCount < 1 || !variantCreationLanguage}
              >
                Create {variantCreationCount} Variant{variantCreationCount > 1 ? "s" : ""}
              </CustomButton>
            </Dialog.Close>
          </div>
        </div>

      </Dialog.Content>
    </Dialog.Root>
  );
}


export { ChatVariantVisualizer, CreateNewChatVariantsModal };
