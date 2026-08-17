import { Dialog, Flex } from "@radix-ui/themes";
import { MessageSquareText } from "lucide-react";
import { useState } from "react";
import CustomInput from "../../../../../elements/input"
import CustomButton from "@/elements/button";

export default function NewBlankBot({
  isChooseTypeModal,
  setIsChooseTypeModal,
  addBlankBot
}: {
  isChooseTypeModal: boolean,
  setIsChooseTypeModal: (isChooseTypeModal: boolean) => void,
  addBlankBot: (type: string, name: string, description: string, designation: string) => void
}) {
  const [botName, setBotName] = useState<string>("");
  const [botUrl, setBotUrl] = useState<string>("");

  const handleCreate = () => {
    addBlankBot("chat", botName, "", botUrl);
    setBotName("");
    setBotUrl("");
  };

  return (
    <Dialog.Root open={isChooseTypeModal} onOpenChange={setIsChooseTypeModal}>
      <Dialog.Content aria-describedby={undefined} maxWidth={"480px"}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b dark:border-[#434447] h-[56px] flex items-center px-5">
            <div className="flex items-center gap-2">
              <MessageSquareText size={18} className="text-[#388aeb]" />
              <p className="text-black text-base font-semibold dark:text-white">
                Add New Bot
              </p>
            </div>
          </div>
        </Dialog.Title>

        <div className="flex flex-col gap-4 p-5">
          <CustomInput
            label="Bot Name"
            placeholder="My Chatbot"
            value={botName}
            onChange={(e) => setBotName(e)}
          />
          <CustomInput
            label="Chatbot URL"
            placeholder="https://www.example.com"
            value={botUrl}
            onChange={(e) => setBotUrl(e)}
          />
        </div>

        <div className="border-t border-[#f5f5f5] dark:border-t dark:border-[#434447]">
          <Flex gap="3" py={"3"} px={"3"} justify="end">
            <Dialog.Close>
              <CustomButton
                onClick={() => setIsChooseTypeModal(false)}
                variant="outline"
                color="gray"
                className="dark:text-white"
              >
                Cancel
              </CustomButton>
            </Dialog.Close>
            <Dialog.Close>
              <CustomButton
                onClick={handleCreate}
                color="blue"
                variant="solid"
                isPrimary
                disabled={botName === "" || botUrl === ""}
              >
                Add Bot
              </CustomButton>
            </Dialog.Close>
          </Flex>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )
}

