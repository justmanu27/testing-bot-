import { Dialog } from "@radix-ui/themes";
import { SuiteType } from "../../../../../utils/typesInterface";
import { useRef, useState } from "react";
import CustomButton from "../../../../../elements/button";
import SearchSelect from "../../../searchSelect";
import { languages } from "../../../../../utils/languages";
import { Plus } from "lucide-react";

interface ModalProps {
  isEditVariantModal: boolean;
  setIsEditVariantModal: (isEditVariantModal: boolean) => void;
  specificSuite: SuiteType;
  handleChange: (count: number, settings: { language: string; count: number }[], customInstructions: string) => void;
}

const EditVariantModal: React.FC<ModalProps> = ({
  isEditVariantModal,
  setIsEditVariantModal,
  specificSuite,
  handleChange
}) => {
  const [isEditSettings, setIsEditSettings] = useState<boolean>(false);
  const [newVariantCount, setNewVariantCount] = useState<number>(specificSuite.default_variant_count || 1);
  const [newVariantLanguageSettings, setNewVariantLanguageSettings] = useState<{ language: string; count: number }[]>(specificSuite.default_variant_language_settings || []);
  const [countsError, setCountsError] = useState<boolean>(false);
  const [variantCreationCustomization, setVariantCreationCustomization] = useState<string>("");

  // Hardcoded values after multi-tenancy removal - always grant full access
  const organization = null;
  const orgRole: string = "org:admin";

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const handleVariantCountChange = (key: string, count: number) => {
    let _settings = newVariantLanguageSettings;
    const oldSettings = newVariantLanguageSettings;

    // if count is 0, remove the language from the settings
    if (count === 0) {
      _settings = _settings.filter((language) => language.language !== key);
    } else {
      // for the language with key == language.language, set the count to count
      _settings = _settings.map((language) => language.language === key ? { ...language, count: count } : language);
    }

    const totalSum = _settings.reduce((acc, curr) => acc + curr.count, 0);

    // if the default is less than the total, set the default to the total
    if (newVariantCount < totalSum) {
      setNewVariantCount(totalSum);
    }

    // set the new settings
    setNewVariantLanguageSettings(_settings);
    setIsEditSettings(true);
    setCountsError(false);
  }

  const handleAddLanguage = (language: string | null) => {
    if (!language) return;

    const existingLanguage = newVariantLanguageSettings.find((l) => l.language === language);
    if (!existingLanguage) {
      setNewVariantLanguageSettings([...newVariantLanguageSettings, { language, count: 1 }]);
    }
    setIsEditSettings(true);

    // check if sum of existing counts is greater than newVariantCount
    const totalSum = newVariantLanguageSettings.reduce((acc, curr) => acc + curr.count, 1);
    if (totalSum > newVariantCount) {
      setNewVariantCount(totalSum);
    }
  };

  return (
    <Dialog.Root open={isEditVariantModal} onOpenChange={setIsEditVariantModal}>
      <Dialog.Content maxWidth="60vw" aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] h-[56px] flex items-center px-5 ">
            <p className=" text-black text-base font-semibold dark:text-white">
              Modify Default Variants for {specificSuite?.name}
            </p>
          </div>
        </Dialog.Title>
        <div className="px-5 pt-2 pb-7">
          <div className="flex flex-col text-sm gap-4">
            <div className="bg-primary p-4 rounded-lg flex items-center">
              <p>
                Increasing the number of Variants will cause executions of your Tests to both use the original recorded prompts,
                as well as a variety of unique but similar prompts. This increases the coverage and robustness of your Tests.
                <br />
                <br />
                For more information on how to most effectively use Variants, please refer to <a href="https://docs.bottest.ai/core-concepts/variants" target="_blank" className="text-[#388aeb] hover:underline">our documentation</a>.
              </p>
            </div>
            {countsError && (
              <div className="bg-dangerLight border border-danger p-4 rounded-lg flex items-center">
                <p>
                  The Default Variant Count must be greater than or equal to the sum of the counts of the languages.
                </p>
              </div>
            )}

            <div className="flex items-center gap-8">
              <p className="">Default Variant Count:</p>
              <input
                placeholder="1"
                className="outline-none dark:bg-transparent border border-[#d2cdcd] rounded-md py-1 px-2"
                type="number"
                name="default_variant_count"
                value={newVariantCount}
                onChange={(e) => {
                  setNewVariantCount(parseInt(e.target.value));
                  setIsEditSettings(true);
                  // check if new count is less than the sum of the counts of the languages
                  const totalSum = newVariantLanguageSettings.reduce((acc, curr) => acc + curr.count, 0);
                  if (parseInt(e.target.value) < totalSum) {
                    setCountsError(true);
                  } else {
                    setCountsError(false);
                  }
                }}
                disabled={
                  orgRole === "org:viewer"
                }
                min="1"
              />
            </div>

            <div className="flex items-center gap-8">
              <p className="whitespace-nowrap">Variant Languages:</p>
              <div className="flex flex-wrap gap-2">
                {newVariantLanguageSettings.map((language, index) => (
                  <div key={index} className="flex gap-4 items-center border border-[#d2cdcd] rounded-md px-2 py-1">
                    <p>{language.language}</p>
                    <input
                      type="number"
                      className="outline-none dark:bg-transparent w-8"
                      value={newVariantLanguageSettings[index].count}
                      onChange={(e) => { handleVariantCountChange(language.language, parseInt(e.target.value)) }}
                      disabled={
                        organization !== null && orgRole === "org:viewer"
                      }
                      min="0"
                    />
                  </div>
                ))}
                <div className="relative">
                  <SearchSelect
                    label="Add Language"
                    icon={<Plus size={14} />}
                    allItems={languages}
                    selectedItems={newVariantLanguageSettings.map((language) => language.language)}
                    onSelect={handleAddLanguage}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col mt-4">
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


          </div>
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
                onClick={() => setIsEditVariantModal(false)}
                variant="outline"
                color="gray"
              >
                Cancel
              </CustomButton>
            </Dialog.Close>
            <Dialog.Close>
              <CustomButton
                onClick={() => {
                  handleChange(
                    newVariantCount,
                    newVariantLanguageSettings,
                    variantCreationCustomization
                  )
                }}
                color="blue"
                variant="solid"
                isPrimary
                disabled={countsError}
              >
                Save Changes
              </CustomButton>
            </Dialog.Close>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )
}

export default EditVariantModal;
