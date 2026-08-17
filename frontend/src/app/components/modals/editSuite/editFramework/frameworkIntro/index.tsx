import { Dialog } from "@radix-ui/themes";
import CustomButton from "@/elements/button";
import { useCallback } from "react";
import Image from "next/image";


interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface UserMetadata {
  showTipsModal?: boolean;
  showStartingUserFlow?: boolean;
  has_viewed_framework?: boolean;
}

const FrameworkIntro: React.FC<ModalProps> = ({ isOpen, onClose }) => {
  const handleDismiss = useCallback(async () => {
    try {
      // User metadata update removed after multi-tenancy removal
      onClose();
    } catch (error) {
      console.error("Error:", error);
      onClose();
    }
  }, [onClose]);

  return (
    <Dialog.Root open={isOpen} onOpenChange={onClose}>
      <Dialog.Content style={{ maxWidth: "700px" }}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b dark:border-[#434447] h-[56px] flex items-center px-5">
            <p className="text-black text-base font-semibold dark:text-white">
              Welcome to the Evaluation Framework
            </p>
          </div>
        </Dialog.Title>

        <div className="px-5">
          <div className="text-sm space-y-4">
            <p>
              The Evaluation Framework outlines steps that are used to determine the results of an Evaluation.
              The Framework is not directly modified, but is instead generated based on the following:
            </p>
            <ul className="list-disc pl-5 space-y-2">
              <li>
                <strong>Success Criteria:</strong> Concisely describe the goal of your Evaluations, and things to look out for or check during Evaluations.
              </li>
              <li>
                <strong>Feedback:</strong> Provide feedback on the Framework to modify the steps and improve the accuracy of your Evaluations.
              </li>
            </ul>
            <div className="flex justify-center">
              <Image src="/assets/framework/framework.svg" alt="Framework Graphic" width={600} height={600} />
            </div>
            <p>
              After modifying either the Success Criteria or Feedback, you can regenerate the Framework to see the changes reflected.
            </p>
          </div>
        </div>

        <div className="border-t border-[#f5f5f5] flex p-3 justify-end">
          <CustomButton
            onClick={handleDismiss}
            color="blue"
            variant="solid"
            isPrimary
          >
            Got it
          </CustomButton>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
};

export default FrameworkIntro;