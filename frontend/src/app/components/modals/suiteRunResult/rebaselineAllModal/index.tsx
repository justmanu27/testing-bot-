import { Dialog, Flex } from "@radix-ui/themes";
import React, { useState } from "react";
import CustomButton from "../../../../../elements/button";
import * as RadioGroup from "@radix-ui/react-radio-group";
import useSuiteRuns from "../../../../../hooks/useSuiteRuns";
import LoadingSpin from "react-loading-spin";
import { toast } from "react-toastify";
interface ModalProps {
  isRebaselineModal: boolean;
  setIsRebaselineModal: (isRebaselineModal: boolean) => void;
  suiteRunId: string;
  onRebaselineSuccess: () => void;
}

interface RadioGroupSectionProps {
  title: string;
  options: {
    id: string;
    value: string;
    label: string;
  }[];
  defaultValue: string;
  onChange?: (value: string) => void;
}

const RadioGroupSection: React.FC<RadioGroupSectionProps> = ({
  title,
  options,
  defaultValue,
  onChange,
}) => {
  return (
    <div className="space-y-2">
      <label className="text-sm font-medium">{title}</label>
      <RadioGroup.Root
        defaultValue={defaultValue}
        className="flex flex-col gap-2"
        onValueChange={onChange}
      >
        {options.map((option) => (
          <div key={option.id} className="flex items-start space-x-2">
            <RadioGroup.Item
              id={option.id}
              value={option.value}
              className="w-4 h-4 mt-1 rounded-full border border-[#e0e0e0] data-[state=checked]:border-[#2563eb] flex-shrink-0 relative hover:bg-[#2563eb]/20 transition-all duration-200"
            >
              <RadioGroup.Indicator className="absolute w-2 h-2 rounded-full bg-[#2563eb] top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2" />
            </RadioGroup.Item>
            <label htmlFor={option.id} className="text-sm cursor-pointer">
              {option.label}
            </label>
          </div>
        ))}
      </RadioGroup.Root>
    </div>
  );
};

const RebaselineAllModal: React.FC<ModalProps> = ({
  isRebaselineModal,
  setIsRebaselineModal,
  suiteRunId,
  onRebaselineSuccess,
}: ModalProps) => {
  const { rebaselineSuiteRun, isLoading } = useSuiteRuns();

  const [replaceStrategy, setReplaceStrategy] = useState('replace');
  const [testSelection, setTestSelection] = useState('failures');
  const [languageSelection, setLanguageSelection] = useState('main');

  const handleRebaseline = async () => {
    rebaselineSuiteRun(suiteRunId, {
      replace_existing: replaceStrategy === 'replace',
      failures_only: testSelection === 'failures',
      main_language_only: languageSelection === 'main'
    }).then(() => {
      setIsRebaselineModal(false);
      onRebaselineSuccess();
      toast.success("Suite rebaselined successfully");
    });
  };

  return (
    <Dialog.Root open={isRebaselineModal} onOpenChange={setIsRebaselineModal}>
      <Dialog.Content maxWidth={"600px"} aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b dark:border-[#434447] py-5 px-5 ">
            <p className="text-black text-base font-semibold dark:text-white">Rebaseline Suite with Suite Run results</p>
          </div>
        </Dialog.Title>

        <div className="px-5 pb-4 text-sm">
          <div className="bg-primary p-4 rounded-lg flex items-center">
            <p className="text-black font-normal text-sm">
              Create new Baselines (and optionally overwrite existing Baselines) for each Test in this Suite.
              The new Baselines will be created using the responses received in this Suite Run. This will cause
              any failed Evaluations in the Suite Run to be overwritten as a Pass.
            </p>
          </div>

          <div className="flex flex-col space-y-6 mt-4">
            <RadioGroupSection
              title="Add or Replace Baselines"
              defaultValue="replace"
              onChange={setReplaceStrategy}
              options={[
                { id: "replace", value: "replace", label: "Replace existing older Baselines in each Test with the the responses from this Suite Run" },
                { id: "add", value: "add", label: "Add new Baselines for each Test without overwriting any existing Baselines" },
              ]}
            />

            <RadioGroupSection
              title="Test Selection"
              defaultValue="failures"
              onChange={setTestSelection}
              options={[
                { id: "failures", value: "failures", label: `Only ${replaceStrategy === 'replace' ? 'overwrite' : 'add'} Baselines for failed and mixed Tests` },
                { id: "all", value: "all", label: `${replaceStrategy === 'replace' ? 'Overwrite' : 'Add'} Baselines for all Tests` },
              ]}
            />

            <RadioGroupSection
              title="Language Selection"
              defaultValue="main"
              onChange={setLanguageSelection}
              options={[
                { id: "main", value: "main", label: `Only allow ${replaceStrategy === 'replace' ? 'overwriting' : 'adding'} Baselines that are in the main language` },
                { id: "all-languages", value: "all-languages", label: `Allow ${replaceStrategy === 'replace' ? 'overwriting' : 'adding'} Baselines for any language in the Test` },
              ]}
            />
          </div>
        </div>

        <div className="border-t border-[#f5f5f5] dark:border-t  dark:border-[#434447]">
          <Flex gap="3" py={"3"} px={"3"} justify="end">
            <Dialog.Close>
              <CustomButton onClick={() => { }} variant="outline" color="gray" className="dark:text-white">
                Cancel
              </CustomButton>
            </Dialog.Close>
            <CustomButton onClick={handleRebaseline} color="blue" variant="solid" isPrimary disabled={isLoading}>
              {isLoading ?
                <div className="flex items-center gap-2">
                  <LoadingSpin
                    size="14px"
                    primaryColor="#388aeb"
                    secondaryColor="#dde4ee"
                    width={"2px"}
                  />
                  <span>Rebaselining Suite</span>
                </div> : "Rebaseline Suite"}
            </CustomButton>
          </Flex>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
};

export default RebaselineAllModal;