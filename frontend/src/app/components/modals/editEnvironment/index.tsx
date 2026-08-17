import { Dialog, Flex, Table } from "@radix-ui/themes";
import React, { useContext, useEffect, useState } from "react";
import {
  EnvironmentType,
  GlobalStateType,
  BotType,
} from "../../../../utils/typesInterface";
import { Trash, CircleAlert, Settings, CircleCheck, CircleDashed } from "lucide-react";
import useAddEnvironment from "../../../../hooks/useAddEnvironment";
import useUpdateEnvironment from "../../../../hooks/useUpdateEnvironment";
import { GlobalStateContext } from "../../../../globalState";
import { v4 as uuidv4 } from "uuid";
import useDeleteEnvironment from "../../../../hooks/useDeleteEnvironment";
import DeleteModal from "../deleteModal";
import CustomButton from "../../../../elements/button";
import EditAutoLoginModal from "./editAutoLoginModal";

interface ModalProps {
  title?: string;
  selectedBot?: BotType | null;
  isEnvironmentModalOpen?: boolean;
  setIsEnvironmentModalOpen: (isEnvironmentModalopen: boolean) => void;
}

const EditEnvironment: React.FC<ModalProps> = ({
  title,
  selectedBot,
  isEnvironmentModalOpen,
  setIsEnvironmentModalOpen,
}: ModalProps) => {
  const { environmentLists, botLists } = useContext(
    GlobalStateContext
  ) as GlobalStateType;

  const { addEnvironment } = useAddEnvironment();
  const { updateEnvironment } = useUpdateEnvironment();
  const { deleteEnvironment } = useDeleteEnvironment();
  // Hardcoded values after multi-tenancy removal - always grant full access
  const orgRole: string = "org:admin";
  const organization = null;

  const [environmentData, setEnvironmentData] = useState<EnvironmentType[]>([]);
  const [isDeleteModal, setIsDeleteModal] = useState(false);
  const [isEditAutoLoginModal, setIsEditAutoLoginModal] = useState(false);
  const [interactionType, setInteractionType] = useState<string>("");

  const [selectedEnvironment, setSelectedEnvironment] = useState<EnvironmentType | null>(null);

  useEffect(
    () =>
      setEnvironmentData(
        environmentLists?.map((environment: EnvironmentType) => ({
          id: environment.id,
          status: environment.status,
          name: environment.name,
          url: environment.url,
          phone_number: environment.phone_number,
          auth_url: environment.auth_url,
          has_auth_replay: environment.has_auth_replay,
          interaction_type: environment.interaction_type,
        }))
      ),
    [environmentLists]
  );

  useEffect(() => {
    setInteractionType(botLists.find((bot) => bot.id === selectedBot?.id)?.interaction_type || "chat");
  }, [selectedBot]);

  const handleDiscard = () => {
    setEnvironmentData([]);
    setIsEnvironmentModalOpen(false);
  };

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement>,
    id: React.Key
  ) => {
    // const value = e.target.value;
    setEnvironmentData(
      (prevData) =>
        prevData &&
        prevData.map((environment) =>
          environment.id === id
            ? {
              ...environment,
              [e.target.name]: e.target.value,
              isEdit: environment?.isNew ? false : true,
            }
            : environment
        )
    );
  };

  const addBlankEnvironment = () => {
    const newEnvironment = {
      id: uuidv4(),
      name: "",
      url: "",
      phone_number: "",
      isNew: true,
      interaction_type: interactionType,
    };
    setEnvironmentData([...environmentData, newEnvironment]);
  };

  const handleSave = () => {
    if (!selectedBot?.id) return;

    const filteredEnvironment = environmentData?.filter(
      (environment) => environment?.isEdit
    );
    if (filteredEnvironment) {
      filteredEnvironment?.map((item) => {
        updateEnvironment(
          item?.id as string,
          item?.name as string,
          item?.url as string,
          item?.phone_number as string,
        );
      });
    }
    const filteredNewEnvironment = environmentData?.filter(
      (environment) => environment?.isNew
    );
    if (filteredNewEnvironment) {
      filteredNewEnvironment?.map(({ id, isEdit, isNew, ...rest }) => {
        if (!rest?.name) return;
        addEnvironment({ bot_id: selectedBot.id, ...rest });
      });
    }
    const filteredDeleteEnvironment = environmentData?.filter(
      (environment) => environment?.isDelete
    );
    if (filteredDeleteEnvironment) {
      filteredDeleteEnvironment?.map((environment) => {
        deleteEnvironment(environment.id);
      });
    }
  };

  const handleDeleteEnvironment = (selectedSuiteId: string) => {
    setEnvironmentData(
      environmentData.map((environment) =>
        environment.id === selectedSuiteId
          ? { ...environment, isDelete: true }
          : environment
      )
    );
  };

  return (
    <>
      <Dialog.Root
        open={isEnvironmentModalOpen}
        onOpenChange={setIsEnvironmentModalOpen}
      >
        <Dialog.Content maxWidth={"860px"} aria-describedby={undefined}>
          <Dialog.Title>
            <div className="border-b border-[#f5f5f5] py-5 px-6 dark:border-b  dark:border-[#434447] ">
              <p className="font-poppin text-black text-base font-semibold dark:text-white  ">
                {title}
              </p>
            </div>
          </Dialog.Title>
          <div>
            <>
              <div className="px-5 pt-4 pb-7">
                {interactionType === "chat" && (
                  <div className="border border-warning dark:border dark:border-[#726943] dark:bg-[#363423] bg-warningLight  px-4 py-3 rounded-lg mb-5 flex gap-2">
                    <div>
                      <CircleAlert
                        fill="#E7C200"
                        className="text-white dark:text-black"
                      />
                    </div>
                    <div className="flex flex-col ">
                      <h1 className="text-black text-normal font-poppin dark:text-white">
                        Note
                      </h1>
                      <p className="text-black text-sm font-poppin dark:text-white">
                        The UI of a different environment should match the UI of
                        original recorded tests. Attempting to run tests on
                        environments where the UI does not match may result in
                        tests failing due to inability to replay or capture data
                        correctly!
                      </p>
                    </div>
                  </div>
                )}

                <Table.Root variant="surface" size={"2"}>
                  <Table.Header>
                    <Table.Row>
                      <Table.ColumnHeaderCell
                        style={{ width: "250px" }}
                        className="border-r border-[#d2cdcd] text-sm font-semibold dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30]"
                      >
                        Name
                      </Table.ColumnHeaderCell>
                      <Table.ColumnHeaderCell
                        style={{ width: "400px" }}
                        className="border-r border-[#d2cdcd] text-sm font-semibold dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30]"
                      >
                        {interactionType === "chat" ? "URL" : "Phone Number"}
                      </Table.ColumnHeaderCell>
                      {interactionType === "chat" && (
                        <Table.ColumnHeaderCell
                          style={{ width: "110px" }}
                          className="border-r border-[#d2cdcd] text-sm font-semibold dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30]"
                        >
                          Auto-Login
                        </Table.ColumnHeaderCell>
                      )}
                      <Table.ColumnHeaderCell
                        style={{ width: "50px" }}
                        className="dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30]"
                      />
                    </Table.Row>
                  </Table.Header>

                  <Table.Body>
                    {environmentData
                      ?.filter((environment) => !environment?.isDelete)
                      .map((environment) => (
                        <Table.Row key={environment.id}>
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b]">
                            {" "}
                            <input
                              className=" py-2  w-[90%] outline-none dark:bg-transparent  "
                              type="text"
                              name="name"
                              placeholder="Enter name"
                              value={`${environment.name}` || ""}
                              onChange={(e) => handleChange(e, environment?.id)}
                              disabled={
                                orgRole === "org:viewer"
                              }
                            />
                          </Table.Cell>
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b]">
                            <div className="flex items-center h-full">
                              {interactionType === "chat" ? (
                                <input
                                  className=" py-2  w-[100%] outline-none dark:bg-transparent "
                                  type="text"
                                  name="url"
                                  placeholder="Enter URL"
                                  value={`${environment.url}` || ""}
                                  onChange={(e) =>
                                    handleChange(e, environment?.id)
                                  }
                                  disabled={
                                    organization !== null &&
                                    orgRole === "org:viewer"
                                  }
                                />
                              ) : (
                                <input
                                  className=" py-2  w-[100%] outline-none dark:bg-transparent "
                                  type="text"
                                  name="phone_number"
                                  placeholder="Enter Phone Number"
                                  value={`${environment.phone_number}` || ""}
                                  onChange={(e) =>
                                    handleChange(e, environment?.id)
                                  }
                                  disabled={
                                    organization !== null &&
                                    orgRole === "org:viewer"
                                  }
                                />
                              )}
                            </div>
                          </Table.Cell>
                          {interactionType === "chat" && (
                            <Table.Cell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b]">
                              {!environment?.isNew && (
                                <button
                                  className="flex items-center justify-center h-full w-full gap-2 border px-2 py-2 rounded-lg border-[#d0d0d0] dark:border-[#434447] hover:border-black/60 dark:hover:border-white/60 transition-all duration-300"
                                  onClick={() => {
                                    setSelectedEnvironment(environment);
                                    setIsEditAutoLoginModal(true);
                                  }}
                                  disabled={
                                    organization !== null &&
                                    orgRole === "org:viewer"
                                  }
                                >
                                  {environment.has_auth_replay ? (
                                    <CircleCheck size={18} className="text-success" />
                                  ) : (
                                    <CircleDashed size={18} className="text-[#d0d0d0]" />
                                  )}
                                </button>
                              )}
                            </Table.Cell>
                          )}
                          <Table.Cell>
                            {!environment?.isNew && (
                              <div className="flex items-center justify-center gap-1.2 h-full">
                                <button
                                  className="outline-none border-none bg-transparent disabled:hover:text-[#adb1bd] disabled:cursor-not-allowed"
                                  onClick={() => {
                                    setIsDeleteModal(true);
                                    setSelectedEnvironment(environment);
                                  }}
                                  disabled={
                                    organization !== null &&
                                    orgRole === "org:viewer"
                                  }
                                >
                                  <Trash color="#E1654A" size={18} />
                                </button>
                              </div>
                            )}
                          </Table.Cell>
                        </Table.Row>
                      ))}

                    <Table.Row>
                      <Table.Cell
                        colSpan={4}
                        className="bg-[#FDFCFA] dark:bg-[#2a2d30] "
                      >
                        <button
                          className={`w-full py-1.5 flex items-center justify-center text-[#388aeb] ] disabled:text-[#adb1bd] disabled:font-medium disabled:cursor-not-allowed `}
                          disabled={
                            orgRole === "org:viewer"
                          }
                          onClick={addBlankEnvironment}
                        >
                          + Add new blank Environment
                        </button>
                      </Table.Cell>
                    </Table.Row>
                  </Table.Body>
                </Table.Root>
              </div>
            </>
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
              if (selectedEnvironment) {
                handleDeleteEnvironment(selectedEnvironment?.id);
                setIsDeleteModal(false);
              }
            }}
            description={`Are you sure you want to delete ${selectedEnvironment?.name}? This action cannot be undone.`}
            isDeleteModal={isDeleteModal}
            setIsDeleteModal={setIsDeleteModal}
            title={`Delete ${selectedEnvironment?.name} Environment`}
          />
        )}

        {isEditAutoLoginModal && selectedEnvironment && (
          <EditAutoLoginModal
            isEditAutoLoginModal={isEditAutoLoginModal}
            setIsEditAutoLoginModal={setIsEditAutoLoginModal}
            chosenEnvironment={selectedEnvironment}
          />
        )}

      </Dialog.Root>
    </>
  );
};

export default EditEnvironment;
