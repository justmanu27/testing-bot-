import { Dialog } from "@radix-ui/themes";
import { useContext, useEffect, useRef, useState } from "react";
import CustomButton from "../../../../elements/button";
import { GlobalStateType, SuiteType } from "../../../../utils/typesInterface";
import EditVariantModal from "./editVariant";
import useUpdateSuite from "../../../../hooks/useUpdateSuite";
import * as Checkbox from "@radix-ui/react-checkbox";
import { Check, Download, Settings } from "lucide-react";
import { GlobalStateContext } from "@/globalState";
import { toast } from "react-toastify";
import useSuites from "../../../../hooks/useSuites";
import ViewAllBaselines from "./viewAllBaselines";
import InfoMark from "../../infoMark";

interface ModalProps {
  isEditIndividualSuiteModal: boolean;
  setIsEditIndividualSuiteModal: (isEditIndividualSuiteModal: boolean) => void;
  specificSuite: SuiteType;
}

const EditIndividualSuite: React.FC<ModalProps> = ({
  isEditIndividualSuiteModal,
  setIsEditIndividualSuiteModal,
  specificSuite,
}) => {
  const [isEditSettings, setIsEditSettings] = useState<boolean>(false);
  const [isEditVariantModal, setIsEditVariantModal] = useState(false);
  const [isViewAllBaselinesModal, setIsViewAllBaselinesModal] = useState(false);

  const [variantCount, setVariantCount] = useState<number>(0);
  const [variantLanguageSettings, setVariantLanguageSettings] = useState<{ language: string; count: number }[]>([]);
  const [variantCustomInstructions, setVariantCustomInstructions] = useState<string>("");
  const [idleTimeoutSeconds, setIdleTimeoutSeconds] = useState<number>(10);
  const [totalTimeoutSeconds, setTotalTimeoutSeconds] = useState<number>(45);

  const [iterationCount, setIterationCount] = useState<number>(0);
  const [successCriteria, setSuccessCriteria] = useState<string>("");
  const [baselinesEnabled, setBaselinesEnabled] = useState<boolean>(true);

  const { setSelectedSuite, selectedSuite } = useContext(GlobalStateContext) as GlobalStateType;
  const { updateSuite } = useUpdateSuite();
  const { fetchSuiteVariantCsv } = useSuites(setSelectedSuite, selectedSuite?.id);

  const handleDownloadVariantCsv = async () => {
    const response = await fetchSuiteVariantCsv(specificSuite.id);

    // Create a blob from the CSV data
    const blob = new Blob([response], { type: 'text/csv' });

    // Create a URL for the blob
    const url = window.URL.createObjectURL(blob);

    // Create a temporary anchor element to trigger download
    const a = document.createElement('a');
    a.href = url;

    // Try to get filename from response if it's a Response object with headers
    let filename = 'variants.csv';
    if (response.headers && response.headers.get) {
      const contentDisposition = response.headers.get('Content-Disposition');
      if (contentDisposition) {
        const filenameMatch = /filename=([^;]+)/.exec(contentDisposition);
        if (filenameMatch && filenameMatch[1]) {
          filename = filenameMatch[1].trim();
        }
      }
    } else {
      // Fallback to generated filename
      const fileName = specificSuite?.name ? specificSuite.name.replace(/\s+/g, '_') : 'suite_variants';
      filename = `${fileName}_variants.csv`;
    }

    a.download = filename;
    document.body.appendChild(a);
    a.click();

    // Clean up
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  }

  const handleVariantLanguageSettingsChange = (
    count: number,
    settings: { language: string; count: number }[],
    customInstructions: string
  ) => {
    setVariantCount(count);
    setVariantLanguageSettings(settings);
    setVariantCustomInstructions(customInstructions);
    setIsEditSettings(true);
  }

  const handleSaveChanges = () => {
    let data = {};
    let modifiedVariants = false;

    // if variant count changed, update
    if (variantCount !== specificSuite?.default_variant_count) {
      data = { ...data, default_variant_count: variantCount };
      modifiedVariants = true;
    }
    // if variant language settings changed, update
    if (variantLanguageSettings !== specificSuite?.default_variant_language_settings) {
      modifiedVariants = true;
      data = { ...data, default_variant_language_settings: variantLanguageSettings };
    }
    // if success criteria changed, update
    if (successCriteria !== specificSuite?.default_success_criteria) {
      data = { ...data, default_success_criteria: successCriteria };
    }
    // if iteration count changed, update
    if (iterationCount !== specificSuite?.default_iteration_count) {
      data = { ...data, default_iteration_count: iterationCount };
    }
    // if baselines enabled changed, update
    if (baselinesEnabled !== specificSuite?.default_baselines_enabled) {
      data = { ...data, default_baselines_enabled: baselinesEnabled };
    }
    // if variant custom instructions exist, add
    if (variantCustomInstructions) {
      data = { ...data, variant_language_settings_custom_instructions: variantCustomInstructions };
    }
    // if idle timeout seconds changed, update
    if (idleTimeoutSeconds !== specificSuite?.idle_timeout_seconds) {
      data = { ...data, idle_timeout_seconds: idleTimeoutSeconds };
    }
    // if total timeout seconds changed, update
    if (totalTimeoutSeconds !== specificSuite?.total_timeout_seconds) {
      data = { ...data, total_timeout_seconds: totalTimeoutSeconds };
    }

    // if data is empty, return
    if (Object.keys(data).length === 0) {
      return;
    }

    // update suite
    updateSuite(specificSuite?.id, data, modifiedVariants);
  }

  useEffect(() => {
    if (specificSuite) {
      setVariantCount(specificSuite?.default_variant_count ?? 0);
      setVariantLanguageSettings(specificSuite?.default_variant_language_settings ?? []);
      setIterationCount(specificSuite?.default_iteration_count ?? 0);
      setSuccessCriteria(specificSuite?.default_success_criteria ?? "");
      setBaselinesEnabled(specificSuite?.default_baselines_enabled ?? true);
      setIdleTimeoutSeconds(specificSuite?.idle_timeout_seconds ?? 10);
      setTotalTimeoutSeconds(specificSuite?.total_timeout_seconds ?? 45);
    }
  }, [specificSuite]);

  return (
    <>
      <Dialog.Root open={isEditIndividualSuiteModal} onOpenChange={setIsEditIndividualSuiteModal}>
        <Dialog.Content maxWidth="1000px" aria-describedby={undefined}>
          <Dialog.Title>
            <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] h-[56px] flex items-center px-5 ">
              <p className=" text-black text-base font-semibold dark:text-white">
                Edit Suite Settings for {specificSuite?.name}
              </p>
            </div>
          </Dialog.Title>

          <div className="px-5 pt-2 pb-7">
            <div className="flex flex-col gap-8">
              <div className="flex flex-col gap-2">
                <label className="text-md font-medium pb-4">Variants & Iterations</label>
                <div className="flex flex-row gap-8">
                  <div className="flex flex-col w-full">
                    <label className="text-sm font-medium">Default Variant Count</label>
                    <div className="w-full flex items-center mt-2">
                    <input
                      onChange={(e) => {
                        setVariantCount(Number(e.target.value));
                        setIsEditSettings(true);
                      }}
                      value={variantCount}
                      className="w-full px-2 py-1.5 border border-[#d0d0d0] rounded font-normal text-sm"
                      placeholder="Enter default Variant count here"
                    />
                      <CustomButton
                        color="gray"
                        variant="outline"
                        className="ml-2"
                        svgIcon={<Settings size={16} />}
                        onClick={() => {
                          setIsEditVariantModal(true);
                        }}
                      >
                        Add / Modify
                      </CustomButton>
                    </div>
                  </div>
                  <div className="flex flex-col w-full">
                    <label className="text-sm font-medium">Default Iteration Count</label>
                    <input
                      onChange={(e) => {
                        setIterationCount(Number(e.target.value));
                        setIsEditSettings(true);
                      }}
                      value={iterationCount}
                      className="mt-2 w-full px-2 py-1.5 border border-[#d0d0d0] rounded font-normal text-sm"
                      placeholder="Enter default Iteration count here"
                    />
                  </div>
                </div>
              </div>
              <div className="flex flex-col w-full border-t border-[#d0d0d0] pt-4">
                <label className="text-md font-medium pb-4">Baselines</label>
                <div className="flex items-center gap-2 my-2">
                  <CustomButton
                    color="gray"
                    variant="outline"
                    className=""
                    svgIcon={<Settings size={16} />}
                    onClick={() => setIsViewAllBaselinesModal(true)}
                  >
                    Modify Baselines
                  </CustomButton>
                </div>
                <div className="flex items-center gap-2 mt-2">
                  <Checkbox.Root
                    onCheckedChange={() => {
                      setBaselinesEnabled(!baselinesEnabled);
                      setIsEditSettings(true);
                    }}
                    checked={!baselinesEnabled}
                    className="border border-[#d9d9d9] hover:bg-violet3 flex h-[17px] w-[17px] appearance-none items-center justify-center rounded-[4px] bg-white  outline-none cursor-pointer "
                  >
                    <Checkbox.Indicator className="text-white bg-[#388aeb] w-full h-full flex items-center justify-center ">
                      <Check size={13} />
                    </Checkbox.Indicator>
                  </Checkbox.Root>
                  <h1 className="text-sm font-normal">
                    {`Ignore all Baselines when performing Evaluations for this Suite.`}
                  </h1>
                </div>
              </div>
              <div className="flex flex-col w-full border-t border-[#d0d0d0] pt-4">
                <label className="text-md font-medium pb-4">Timeout Settings</label>
                <div className="flex items-center gap-2 mt-2">
                  <div className="flex flex-col w-full">
                    <label className="text-sm font-medium flex items-center gap-2">Default Idle Timeout <InfoMark info="The time to wait with no activity from the chatbot before assuming the response is complete." /></label>
                    <div className="w-full flex items-center mt-2">
                      <input
                        onChange={(e) => {
                          setIdleTimeoutSeconds(Number(e.target.value));
                          setIsEditSettings(true);
                        }}
                        value={idleTimeoutSeconds}
                        className="w-full px-2 py-1.5 border border-[#d0d0d0] rounded font-normal text-sm"
                        placeholder="Enter default Idle Timeout here"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col w-full">
                    <label className="text-sm font-medium flex items-center gap-2">Default Total Timeout <InfoMark info="The total time to wait for a chatbot's response before assuming it is complete." /></label>
                    <input
                      onChange={(e) => {
                        setTotalTimeoutSeconds(Number(e.target.value));
                        setIsEditSettings(true);
                      }}
                      value={totalTimeoutSeconds}
                      className="mt-2 w-full px-2 py-1.5 border border-[#d0d0d0] rounded font-normal text-sm"
                      placeholder="Enter default Total Timeout here"
                    />
                  </div>
                </div>
              </div>
              <div className="flex flex-col w-full border-t border-[#d0d0d0] pt-4">
                <label className="text-md font-medium pb-4">Export Data</label>
                <div className="flex items-center gap-2 mt-2">
                  <CustomButton
                    color="gray"
                    variant="outline"
                    className=""
                    svgIcon={<Download size={16} />}
                    onClick={handleDownloadVariantCsv}
                  >
                    Download All Variants (CSV)
                  </CustomButton>
                </div>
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
                  onClick={() => setIsEditIndividualSuiteModal(false)}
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
                  disabled={variantCount === 0 || iterationCount === 0 || !isEditSettings}
                >
                  Save Changes
                </CustomButton>
              </Dialog.Close>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Root>
      {isEditVariantModal && (
        <EditVariantModal
          isEditVariantModal={isEditVariantModal}
          setIsEditVariantModal={setIsEditVariantModal}
          specificSuite={specificSuite}
          handleChange={handleVariantLanguageSettingsChange}
        />
      )}
      {isViewAllBaselinesModal && (
        <ViewAllBaselines
          isViewAllBaselinesModal={isViewAllBaselinesModal}
          setIsViewAllBaselinesModal={setIsViewAllBaselinesModal}
          specificSuite={specificSuite}
        />
      )}
    </>
  )
}

export default EditIndividualSuite;
