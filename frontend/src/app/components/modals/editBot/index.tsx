import { Dialog, Flex, Table } from "@radix-ui/themes";
import React, { useContext, useEffect, useState } from "react";
import { CopyPlus, Trash, CloudDownload, Phone, MessageSquareText } from "lucide-react";
import { BotType, GlobalStateType } from "../../../../utils/typesInterface";

interface ExtendedBotType extends BotType {
  org_id?: string;
  org_name?: string;
  org_slug?: string;
}
import useAddBot from "../../../../hooks/useAddBot";
import useUpdateBot from "../../../../hooks/useUpdateBot";
import { GlobalStateContext } from "../../../../globalState";
import { v4 as uuidv4 } from "uuid";
import useDeleteBot from "../../../../hooks/useDeleteBot";
import DeleteModal from "../deleteModal";
import useDuplicateBot from "../../../../hooks/useDuplicateBot";
import * as Tooltip from "@radix-ui/react-tooltip";
import CustomButton from "../../../../elements/button";
import useTransferBot from "../../../../hooks/useTransferBot";
import useUserBots from "../../../../hooks/useUserBots";
import ResizableTextarea from "../../resizableTextArea";
import NewBlankBotModal from "./newBlankBot";

interface ModalProps {
  title?: string;
  isBotsModalOpen?: boolean;
  setIsBotsModalOpen: (isBotsModalopen: boolean) => void;
}

const EditBot: React.FC<ModalProps> = ({
  title,
  isBotsModalOpen,
  setIsBotsModalOpen,
}: ModalProps) => {
  const { botLists } = useContext(GlobalStateContext) as GlobalStateType;
  const [isDeleteModal, setIsDeleteModal] = useState(false);
  const [isImportModal, setIsImportModal] = useState(false);
  const [isAddBotModal, setIsAddBotModal] = useState(false);
  const [selectedBot, setSelectedBot] = useState<BotType | null>(null);
  // Hardcoded values after multi-tenancy removal - always grant full access
  const orgRole: string = "org:admin";
  const organization = null;
  const { addBot } = useAddBot();
  const { deleteBot } = useDeleteBot();
  const { updateBot } = useUpdateBot();
  const { duplicateBot, isLoading: loading } = useDuplicateBot();
  const [botData, setBotData] = useState<BotType[]>([]);

  const { transferBot } = useTransferBot();
  const { fetchUserBots, userBots } = useUserBots();

  const [filteredUserBots, setFilteredUserBots] = useState<ExtendedBotType[]>([]);

  useEffect(() => {
    fetchUserBots();
  }, []);

  useEffect(() => {
    setFilteredUserBots(
      userBots?.filter(
        (bot) => !botLists.some((listedBot) => listedBot.id === bot.id)
      )
    );
  }, [userBots, botLists]);

  useEffect(() => {
    setBotData(
      botLists?.map((bot: BotType) => ({
        id: bot.id,
        name: bot.name,
        description: bot.description,
        interaction_type: bot.interaction_type,
      }))
    );
  }, [botLists]);

  const handleDiscard = () => {
    setBotData([]);
    setIsBotsModalOpen(false);
  };

  const handleChange = (
    e:
      | React.ChangeEvent<HTMLInputElement>
      | React.ChangeEvent<HTMLTextAreaElement>,
    id: React.Key
  ) => {
    const { name, value } = e.target;
    setBotData(
      (prevData) =>
        prevData &&
        prevData.map((bot) =>
          bot.id === id
            ? { ...bot, [name]: value, isEdit: bot?.isNew ? false : true }
            : bot
        )
    );
  };

  const addBlankBot = (type: string, name: string, description: string, designation: string) => {
    let newBot = {
      id: uuidv4(),
      name: name,
      description: description,
      isNew: true,
      isDelete: false,
      interaction_type: type,
      designation: designation,
    };

    setBotData([...botData, newBot]);
  };

  const handleSave = () => {
    const filteredUpdateBot = botData?.filter((bot) => bot?.isEdit);
    if (filteredUpdateBot) {
      filteredUpdateBot?.map((item) => {
        updateBot(item?.id as string, item?.name as string, item?.description as string);
      });
    }
    const filteredNewBot = botData?.filter((bot) => bot?.isNew);
    if (filteredNewBot) {
      filteredNewBot?.map((item) => {
        if (!item?.name) return;
        addBot(item?.name as string, item?.description as string, item?.interaction_type as string, item?.designation as string);
      });
    }
    const filteredDeleteBot = botData?.filter((bot) => bot?.isDelete);
    if (filteredDeleteBot) {
      filteredDeleteBot?.map((item) => {
        deleteBot(item.id);
      });
    }

    const filteredDuplicateBot = botData?.filter((bot) => bot?.isDuplicate);
    if (filteredDuplicateBot) {
      filteredDuplicateBot?.map((item) => {
        if (!item?.duplicateId) return;
        duplicateBot(item?.duplicateId);
      });
    }
  };

  const handleDeleteBot = (selectedBotId: string) => {
    setBotData(
      botData.map((bot) =>
        bot.id === selectedBotId ? { ...bot, isDelete: true } : bot
      )
    );
  };

  const handleCopyBot = (bot: BotType) => {
    const newBot = {
      id: uuidv4(),
      name: `${bot?.name} (Copy)`,
      description: bot?.description,
      isNew: false,
      isDelete: false,
      isDuplicate: true,
      duplicateId: bot?.id,
    };
    setBotData([...botData, newBot]);
  };

  return (
    <Dialog.Root open={isBotsModalOpen} onOpenChange={setIsBotsModalOpen}>
      <Dialog.Content maxWidth={"90vw"} aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] py-5 px-6 ">
            <p className="font-poppin text-black text-base font-semibold dark:text-white ">
              {title}
            </p>
          </div>
        </Dialog.Title>
        <div>
          <div className="px-5 pt-4 pb-7">
            <Table.Root variant="surface" size={"2"}>
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeaderCell
                    style={{ width: "50px" }}
                    className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold"
                  >
                    Type
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "15vw" }}
                    className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold"
                  >
                    Name
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "" }}
                    className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold"
                  >
                    Description (Optional)
                  </Table.ColumnHeaderCell>

                  <Table.ColumnHeaderCell className="dark:bg-[#2a2d30]" style={{ width: "80px" }}></Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>

              <Table.Body>
                {botData
                  ?.filter((item) => !item?.isDelete)
                  .map((bot) => (
                    <Table.Row key={bot.id}>
                      <Table.Cell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b]">
                        <div className="flex items-center justify-center h-full">
                          <Tooltip.Provider skipDelayDuration={100}>
                            <Tooltip.Root delayDuration={100}>
                              <Tooltip.Trigger asChild>
                                {bot?.interaction_type === "phone" ? <Phone size={18} /> : <MessageSquareText size={18} />}
                              </Tooltip.Trigger>
                              <Tooltip.Portal>
                                <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black" sideOffset={5}>
                                  {bot?.interaction_type === "phone" ? "Voicebot" : "Chatbot"}
                                  <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                                </Tooltip.Content>
                              </Tooltip.Portal>
                            </Tooltip.Root>
                          </Tooltip.Provider>
                        </div>
                      </Table.Cell>
                      <Table.Cell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b]">
                        <ResizableTextarea
                          value={bot.name || ""}
                          onChange={(e) => handleChange(e, bot?.id)}
                          placeholder="Enter name"
                          disabled={orgRole === "org:viewer"}
                          name="name"
                        />
                      </Table.Cell>
                      <Table.Cell
                        className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] ">
                        <ResizableTextarea
                          value={bot.description || ""}
                          onChange={(e) => handleChange(e, bot?.id)}
                          placeholder="You can enter a description of the Bot for improved accuracy in both Evaluations and generated presets."
                          disabled={orgRole === "org:viewer"}
                          name="description"
                        />
                      </Table.Cell>

                      <Table.Cell>
                        {bot?.isNew ||
                          (!bot?.isDuplicate && (
                            <div className="flex items-center justify-center gap-1.2 h-full">
                              <Tooltip.Provider skipDelayDuration={100}>
                                <Tooltip.Root delayDuration={100}>
                                  <Tooltip.Trigger asChild>
                                    <button
                                      onClick={() => handleCopyBot(bot)}
                                      disabled={
                                        orgRole === "org:viewer" ||
                                        loading
                                      }
                                      className="outline-none border-none bg-transparent hover:text-[#388aeb] disabled:hover:text-[#adb1bd] disabled:cursor-not-allowed"
                                    >
                                      <CopyPlus size={18} />
                                    </button>
                                  </Tooltip.Trigger>
                                  <Tooltip.Portal>
                                    <Tooltip.Content
                                      className="TooltipContent dark:bg-white dark:text-black"
                                      sideOffset={5}
                                    >
                                      Create a copy of Bot
                                      <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                                    </Tooltip.Content>
                                  </Tooltip.Portal>
                                </Tooltip.Root>
                              </Tooltip.Provider>

                              <Tooltip.Provider skipDelayDuration={100}>
                                <Tooltip.Root delayDuration={100}>
                                  <Tooltip.Trigger asChild>
                                    <button
                                      className=" ml-3 outline-none border-none bg-transparent  disabled:cursor-not-allowed"
                                      onClick={() => {
                                        setIsDeleteModal(true);
                                        setSelectedBot(bot);
                                      }}
                                      disabled={
                                        organization !== null &&
                                        orgRole === "org:viewer"
                                      }
                                    >
                                      <Trash color="#E1654A" size={18} />
                                    </button>
                                  </Tooltip.Trigger>
                                  <Tooltip.Portal>
                                    <Tooltip.Content
                                      className="TooltipContent dark:bg-white dark:text-black"
                                      sideOffset={5}
                                    >
                                      Delete Bot
                                      <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                                    </Tooltip.Content>
                                  </Tooltip.Portal>
                                </Tooltip.Root>
                              </Tooltip.Provider>
                            </div>
                          ))}
                      </Table.Cell>
                    </Table.Row>
                  ))}

                <Table.Row>
                  <Table.Cell
                    colSpan={4}
                    className="bg-[#FDFCFA] dark:bg-[#2a2d30] "
                  >
                    <button
                      className={`w-full py-1.5 flex items-center justify-center text-[#388aeb] ] disabled:text-[#adb1bd] disabled:font-medium disabled:cursor-not-allowed   `}
                      onClick={() => setIsAddBotModal(true)}
                      disabled={
                        orgRole === "org:viewer"
                      }
                    >
                      + Add Bot
                    </button>
                  </Table.Cell>
                </Table.Row>
              </Table.Body>
            </Table.Root>
          </div>
        </div>

        <div className="border-t border-[#f5f5f5] dark:border-t  dark:border-[#434447]">
          <Flex gap="3" py={"3"} px={"3"} justify="end">
            <Dialog.Close>
              <CustomButton
                onClick={handleDiscard}
                variant="outline"
                color="gray"
                className="dark:text-white"
              >
                Cancel
              </CustomButton>
            </Dialog.Close>
            <Dialog.Close>
              <CustomButton
                onClick={handleSave}
                color="blue"
                variant="solid"
                disabled={orgRole === "org:viewer"}
                isPrimary
              >
                Save changes
              </CustomButton>
            </Dialog.Close>
          </Flex>
        </div>
      </Dialog.Content>
      {isDeleteModal && (
        <DeleteModal
          onClick={() => {
            if (selectedBot) {
              handleDeleteBot(selectedBot?.id);
              setIsDeleteModal(false);
            }
          }}
          description={`Are you sure you want to delete ${selectedBot?.name}? This will also delete all associated Suites, Environments, and Tests. This action cannot be undone.`}
          isDeleteModal={isDeleteModal}
          setIsDeleteModal={setIsDeleteModal}
          title={`Delete "${selectedBot?.name}" Bot`}
        />
      )}
      {isImportModal && (
        <Dialog.Root open={isImportModal} onOpenChange={setIsImportModal}>
          <Dialog.Content aria-describedby={undefined} maxWidth={"80vw"}>
            <Dialog.Title>
              <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] h-[56px] flex items-center px-5 ">
                <p className=" text-black text-base font-semibold dark:text-white">
                  Transfer Bot to Personal Account
                </p>
              </div>
            </Dialog.Title>

            <div className="px-5 pt-2 pb-7">
              <div className=" border border-danger dark:border-dangerLight bg-dangerLight dark:bg-danger px-4 rounded-lg mb-5 flex items-center py-3.5 gap-3  ">
                <div className="flex flex-col ">
                  <p className="text-black dark:text-white text-sm font-normal">
                    Selecting a Bot will transfer all of its associated data to the account.
                    This includes Suites, Environments, Tests, and all historical Test/Suite Run data for the Bot. After transferring,
                    the previous Organization will no longer have access to the Bot or any of its associated data.
                  </p>
                </div>
              </div>

              <Table.Root variant="surface" size={"2"}>
                <Table.Header>
                  <Table.Row>
                    <Table.ColumnHeaderCell
                      className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold"
                    >
                      Organization Name
                    </Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell
                      className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold"
                    >
                      Organization Slug
                    </Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell
                      className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold"
                    >
                      Bot Name
                    </Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell
                      className="dark:bg-[#2a2d30]"
                      style={{ width: "100px" }}
                    >
                    </Table.ColumnHeaderCell>
                  </Table.Row>
                </Table.Header>

                <Table.Body>
                  {filteredUserBots.map((bot: ExtendedBotType) => (
                    <Table.Row key={bot.id}>
                      <Table.Cell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b]">
                        <div className="p-2">
                          {bot.org_name ? bot.org_name : "Personal Account"}
                        </div>
                      </Table.Cell>
                      <Table.Cell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b]">
                        <div className="p-2">
                          {bot.org_slug ? bot.org_slug : "Personal Account"}
                        </div>
                      </Table.Cell>
                      <Table.Cell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b]">
                        <div className="p-2">
                          {bot.name}
                        </div>
                      </Table.Cell>
                      <Table.Cell>
                        <div className="flex items-center justify-center gap-1.2 h-full">
                          <CustomButton
                            color="blue"
                            variant="solid"
                            isPrimary
                            onClick={() => {
                              transferBot(bot.id, botLists);
                              setIsImportModal(false);
                            }}
                            disabled={
                              orgRole === "org:viewer"
                            }
                          >
                            <CloudDownload size={18} />
                            Transfer Bot
                          </CustomButton>
                        </div>
                      </Table.Cell>
                    </Table.Row>
                  ))}
                </Table.Body>
              </Table.Root>
            </div>

            <div className="border-t border-[#f5f5f5] dark:border-t  dark:border-[#434447]">
              <Flex gap="3" py={"3"} px={"3"} justify="end">
                <Dialog.Close>
                  <CustomButton
                    onClick={() => { }}
                    variant="outline"
                    color="red"
                    className="dark:text-white"
                    isDanger
                  >
                    Cancel
                  </CustomButton>
                </Dialog.Close>

              </Flex>
            </div>
          </Dialog.Content>
        </Dialog.Root>
      )
      }

      {isAddBotModal && (
        <NewBlankBotModal
          isChooseTypeModal={isAddBotModal}
          setIsChooseTypeModal={setIsAddBotModal}
          addBlankBot={addBlankBot}
        />
      )}
    </Dialog.Root>
  );
};

export default EditBot;
