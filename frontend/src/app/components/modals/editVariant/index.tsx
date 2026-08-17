import { Dialog } from "@radix-ui/themes";
import React, { useState, useEffect, useRef, useContext } from "react";
import CustomButton from "../../../../elements/button";
import { Plus } from "lucide-react";
import useVariants from "../../../../hooks/useVariants";
import useUpdateTest from "../../../../hooks/useUpdateTest";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import { GlobalStateContext } from "../../../../globalState";
import { GlobalStateType, VariantType } from "../../../../utils/typesInterface";
import { getVariantLetter } from "../../../../utils/common";
import { ChatVariantVisualizer, CreateNewChatVariantsModal } from "./chat";


interface ModalProps {
  isEditVariantModal: boolean;
  setIsEditVariantModal: (isEditVariantModal: boolean) => void;
}

const EditVariantModal: React.FC<ModalProps> = ({
  isEditVariantModal,
  setIsEditVariantModal,
}: ModalProps) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const { fetchVariantsForTest, updateVariant, deleteVariant, createVariants, isLoading } = useVariants();
  const { selectedTestId, selectedVariantId, selectedTestName } = useContext(GlobalStateContext) as GlobalStateType;
  const { updateTestVariantCount } = useUpdateTest();

  const [existingVariants, setExistingVariants] = useState<VariantType[] | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<VariantType | null>(null);
  const [isEditVariant, setIsEditVariant] = useState<boolean>(false);
  const [modifiedVariantIds, setModifiedVariantIds] = useState<string[]>([]);
  const [isCreatingNewVariants, setIsCreatingNewVariants] = useState<boolean>(false);
  const [variantCreationCount, setVariantCreationCount] = useState<number>(1);
  const [variantCreationLanguage, setVariantCreationLanguage] = useState<string | null>(null);
  const [variantCreationCustomization, setVariantCreationCustomization] = useState<string>("");


  const adjustTextareaHeight = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = `${textarea.scrollHeight}px`;
    }
  };

  const handleDeleteVariant = async () => {
    if (!existingVariants) return;
    if (!selectedVariant) return;
    if (!selectedTestId) return;

    await deleteVariant(selectedVariant.id);

    // update existingVariants and selectedVariant
    const new_variants = existingVariants.filter(variant => variant.id !== selectedVariant.id);
    setExistingVariants(new_variants);
    setSelectedVariant(new_variants[0]);

    // update test to not use default variant count
    updateTestVariantCount(selectedTestId);
  };

  const handleUpdateVariants = async () => {
    if (!existingVariants) return;
    if (!selectedVariant) return;
    // for each variantId in modifiedVariantIds, update the variant, pasisng existingVariant.replay_json
    for (const variantId of modifiedVariantIds) {
      if (variantId === selectedVariant.id) {
        await updateVariant(variantId, selectedVariant.replay_json!);
        continue;
      }

      const variant = existingVariants.find(variant => variant.id === variantId);
      if (variant?.replay_json) {
        await updateVariant(variantId, variant.replay_json);
      }
    }
  };

  const handleCreateVariants = async () => {
    if (!variantCreationCount || variantCreationCount < 1) return;
    if (!variantCreationLanguage) return;
    if (!selectedTestId) return;

    const new_variants = await createVariants(selectedTestId, variantCreationCustomization, variantCreationLanguage, variantCreationCount);

    // When numberOfVariants > 1, createVariants returns ALL variants (not just new ones)
    // So we should replace existingVariants, not append to it
    if (variantCreationCount > 1) {
      // new_variants contains all variants from the GET request
      setExistingVariants(new_variants);
    } else {
      // For single variant creation, append the new variant
      setExistingVariants([...(existingVariants || []), ...new_variants]);
    }
    setSelectedVariant(new_variants.length > 0 ? new_variants[new_variants.length - 1] : null);

    // update test to not use default variant count (await to prevent race conditions)
    await updateTestVariantCount(selectedTestId);
  }

  useEffect(() => {
    if (!selectedTestId) return;
    if (!isEditVariantModal) return;

    fetchVariantsForTest(selectedTestId).then((variants) => {
      setExistingVariants(variants);

      if (selectedVariantId) {
        setSelectedVariant(variants.find((variant: VariantType) => variant.id === selectedVariantId));
      } else {
        setSelectedVariant(variants[0]);
      }
    });
  }, [isEditVariantModal])

  useEffect(() => {
    adjustTextareaHeight();
  }, [variantCreationCustomization]);

  return (
    <div>
      <Dialog.Root open={isEditVariantModal} onOpenChange={setIsEditVariantModal}>
        <Dialog.Content maxWidth="70vw" aria-describedby={undefined}>
          <Dialog.Title>
            <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] h-[56px] flex items-center px-5 ">
              <p className=" text-black text-base font-semibold dark:text-white">
                Modify Variants for {selectedTestName?.length && selectedTestName.length > 60 ? selectedTestName.slice(0, 60) + "..." : selectedTestName}
              </p>
            </div>
          </Dialog.Title>

          {isLoading || !existingVariants || !selectedVariant ? (
            <div className="px-5 pt-2 pb-7">
              <Skeleton count={1} height={40} />
              <Skeleton count={1} height={200} className="mt-2" />
            </div>
          ) : (
            <div className="px-5 pt-2 pb-7 max-h-[70vh] overflow-auto">
              {existingVariants && (
                <div className="flex mb-2 w-full bg-white text-sm border-[#d9d9d9] border dark:border-[#434447] rounded-lg overflow-auto">
                  {existingVariants?.map((item, i) => (
                    <button
                      key={i}
                      className={`w-full whitespace-nowrap px-3.5 py-1.5 text-black dark:text-white font-light font-poppin border-r border-[#f0f0f0] dark:border-[#434447] ${i === 0 ? "rounded-l-lg" : ""
                        } ${item?.id === selectedVariant?.id
                          ? "bg-[#f5f5f5] text-black dark:bg-black/50 dark:text-white "
                          : "dark:bg-black"
                        }`}
                      onClick={() => {
                        setSelectedVariant(item);
                      }}
                    >
                      {getVariantLetter(i)} - {item?.language}
                    </button>
                  ))}
                  <button
                    className="w-full flex justify-center items-center bg-white dark:bg-black text-black/70 hover:text-white px-3.5 py-1.5 dark:text-white dark:hover:text-black/70 font-light font-poppin border-r border-[#f0f0f0] hover:bg-[#388aeb] dark:hover:bg-[#388aeb] transition-all duration-200"
                    onClick={() => setIsCreatingNewVariants(true)}
                  >
                    <Plus size={16} />
                  </button>
                </div>
              )}
              <ChatVariantVisualizer
                selectedVariant={selectedVariant}
                setSelectedVariant={setSelectedVariant}
                existingVariants={existingVariants}
                setIsEditVariant={setIsEditVariant}
                modifiedVariantIds={modifiedVariantIds}
                setModifiedVariantIds={setModifiedVariantIds}
                handleDeleteVariant={handleDeleteVariant}
              />
            </div>
          )}

          <div className="border-t border-[#f5f5f5] flex p-3 items-center">
            <div className="mr-auto ml-2">
              {isEditVariant && (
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
                  onClick={handleUpdateVariants}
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
      {isCreatingNewVariants && (
        <CreateNewChatVariantsModal
          isCreatingNewVariants={isCreatingNewVariants}
          setIsCreatingNewVariants={setIsCreatingNewVariants}
          selectedTestName={selectedTestName || ""}
          variantCreationCount={variantCreationCount}
          setVariantCreationCount={setVariantCreationCount}
          variantCreationLanguage={variantCreationLanguage}
          setVariantCreationLanguage={setVariantCreationLanguage}
          variantCreationCustomization={variantCreationCustomization}
          setVariantCreationCustomization={setVariantCreationCustomization}
          handleCreateVariants={handleCreateVariants}
        />
      )}
    </div>
  );
};

export default EditVariantModal;
