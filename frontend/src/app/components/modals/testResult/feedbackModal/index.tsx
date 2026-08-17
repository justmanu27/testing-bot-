import { Dialog, Flex } from "@radix-ui/themes";
import React, { useState, useContext } from "react";
import CustomButton from "../../../../../elements/button";
import { EvaluationType, GlobalStateType } from "@/utils/typesInterface";
import * as RadioGroup from "@radix-ui/react-radio-group";
import CustomTextarea from "@/elements/textarea";
import useFramework from "../../../../../hooks/useFramework";
import { GlobalStateContext } from "@/globalState";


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
          <div key={option.id} className="flex items-center space-x-2">
            <RadioGroup.Item
              id={option.id}
              value={option.value}
              className="w-4 h-4 rounded-full border border-[#e0e0e0] data-[state=checked]:border-[#2563eb] flex-shrink-0 relative hover:bg-[#2563eb]/20 transition-all duration-200"
            >
              <RadioGroup.Indicator className="absolute w-2 h-2 rounded-full bg-[#2563eb] top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2" />
            </RadioGroup.Item>
            <label htmlFor={option.id} className="text-sm cursor-pointer opacity-80 hover:opacity-100 transition-all duration-200">
              {option.label}
            </label>
          </div>
        ))}
      </RadioGroup.Root>
    </div>
  );
};


interface ModalProps {
  isFeedbackModal: boolean;
  setIsFeedbackModal: (isFeedbackModal: boolean) => void;
  evaluation: EvaluationType;
  isSuiteRun: boolean;
  onFinishFeedback: (rebaselineOption: RebaselineOption) => void;
}

type RebaselineOption = "single" | "test_run" | "suite_run";


const FeedbackModal: React.FC<ModalProps> = ({
  isFeedbackModal,
  setIsFeedbackModal,
  evaluation,
  isSuiteRun,
  onFinishFeedback,
}: ModalProps) => {
  // define constants based on evaluation
  let options = [
    { id: "single", value: "single", label: "Only this Evaluation" },
    { id: "test_run", value: "test_run", label: `All Evaluations in this Test Run that ${evaluation.status}ed` },
  ]
  if (isSuiteRun) {
    options.push({ id: "suite_run", value: "suite_run", label: `All Evaluations in this Suite Run that ${evaluation.status}ed` });
  }

  const { createFeedback } = useFramework();
  const { selectedSuite } = useContext(GlobalStateContext) as GlobalStateType;

  const [feedback, setFeedback] = useState("");
  const [rebaselineOption, setRebaselineOption] = useState<RebaselineOption>("single");

  const handleSubmitFeedback = () => {
    if (!selectedSuite?.id) return;
    if (!rebaselineOption) return;

    createFeedback(selectedSuite?.id, feedback, rebaselineOption, evaluation.id);

    onFinishFeedback(rebaselineOption);
    setIsFeedbackModal(false);
  }

  return (
    <Dialog.Root open={isFeedbackModal} onOpenChange={setIsFeedbackModal}>
      <Dialog.Content maxWidth={"600px"} aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b dark:border-[#434447] py-5 px-5 ">
            <p className="text-black text-base font-semibold dark:text-white">Provide Feedback on Evaluation and Re-Evaluate result</p>
          </div>
        </Dialog.Title>

        <div className="px-5 pb-4 text-sm">
          <div className="bg-primary p-4 rounded-lg flex items-center">
            <p className="text-black font-normal text-sm">
              The feedback you provide is used to regenerate the Suite&apos;s Evaluation Framework, improving the accuracy of all future Evaluations in this Suite.
            </p>
          </div>

          <div className="flex flex-col space-y-6 mt-4">
            <div className="flex flex-col">
              <label className="text-sm font-medium mb-2 ml-1">Enter Feedback</label>
              <CustomTextarea
                placeholder={`This Evaluation should ${evaluation.status === "Fail" ? "pass" : "fail"} because...`}
                className="w-full"
                value={feedback}
                onChange={(value) => setFeedback(value)}
              />
            </div>

            <RadioGroupSection
              title="Re-Evaluate after Updating Framework"
              options={options}
              defaultValue={rebaselineOption}
              onChange={(value) => setRebaselineOption(value as RebaselineOption)}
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
            <CustomButton onClick={handleSubmitFeedback} color="blue" variant="solid" isPrimary disabled={!feedback || !rebaselineOption}>
              Submit Feedback
            </CustomButton>
          </Flex>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
};

export default FeedbackModal;