import { Dialog, Flex } from "@radix-ui/themes";
import React from "react";
import CustomButton from "../../../../elements/button";
import Image from "next/image";

interface ModalProps {
  isOnboardingModal?: boolean;
  setIsOnboardingModal: (isDeleteModal: boolean) => void;
}

const OnboardingModal: React.FC<ModalProps> = ({
  isOnboardingModal,
  setIsOnboardingModal,
}: ModalProps) => {
  return (
    <Dialog.Root open={isOnboardingModal} onOpenChange={setIsOnboardingModal}>
      <Dialog.Content maxWidth="800px" aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] h-[56px] flex items-center px-5 ">
            <p className=" text-black text-base font-semibold dark:text-white">
              Welcome to bottest.ai!
            </p>
          </div>
        </Dialog.Title>

        <div className="px-5 pt-2 pb-7">
          <div className="h-auto w-auto">
            <Image
              src="/assets/welcome.svg"
              alt="Welcome splash"
              width={1400}
              height={560}
              className="rounded-lg"
              priority={false}
            />
          </div>
          <p className="text-black font-normal text-md dark:text-white ">
            Welcome to bottest.ai! We&apos;re excited to have you on board.
            <br /><br />
            To help get acquainted with the bottest.ai platform, we recommend either watching our{" "}
            <a
              href="https://www.youtube.com/watch?v=D-4e76teCnA"
              target="_blank"
              className="text-[#388AEB] underline"
            >
              Introductory Video
            </a>
            {" "}or reading through the{" "}
            <a
              href="https://docs.bottest.ai/getting-started/quickstart-tutorial"
              target="_blank"
              className="text-[#388AEB] underline"
            >
              Quickstart Tutorial
            </a>.
            <br /><br />
            You&apos;ll need to{" "}
            <a
              href="https://chromewebstore.google.com/detail/bottestai/pagedbefhikbkdlkmhfohdlafjkielln"
              target="_blank"
              className="text-[#388AEB] underline"
            >
              download our Chrome Extension
            </a>
            {" "}to record and run Tests from the browser.
          </p>
        </div>

        <div className="border-t border-[#f5f5f5] dark:border-t dark:border-[#434447]">
          <Flex gap="3" py={"3"} px={"3"} justify="end">
            <Dialog.Close>
              <CustomButton
                onClick={() => { }}
                variant="outline"
                color="gray"
                className="dark:text-white"
              >
                Close
              </CustomButton>
            </Dialog.Close>
            <CustomButton
              onClick={() => {
                window.open(
                  "https://chromewebstore.google.com/detail/bottestai/pagedbefhikbkdlkmhfohdlafjkielln",
                  "_blank",
                  "noopener,noreferrer"
                )
              }}
              variant="solid"
              color="blue"
              className="dark:text-white"
              isPrimary
            >
              Get Started
            </CustomButton>
          </Flex>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
};

export default OnboardingModal;
