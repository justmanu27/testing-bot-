import { Dialog, Table } from "@radix-ui/themes";
import React, { useContext, useEffect, useState } from "react";
import CustomButton from "../../../../elements/button";
import {
  GlobalStateType,
  SuiteType,
  BotType
} from "../../../../utils/typesInterface";
import { v4 as uuidv4 } from "uuid";
import { Sheet, Bot } from "lucide-react";
import useUpdateSuite from "../../../../hooks/useUpdateSuite";
import useAddSuite from "../../../../hooks/useAddSuite";
import { GlobalStateContext } from "../../../../globalState";
import useDeleteSuite from "../../../../hooks/useDeleteSuite";
import DeleteModal from "../deleteModal";
import * as Tooltip from "@radix-ui/react-tooltip";
import useDuplicateSuite from "../../../../hooks/useDuplicateSuite";
import ResizableTextarea from "../../resizableTextArea";
import GenerateSuiteFromCSVModal from "../generateSuiteFromCSV";
import ImportSuiteFromBotModal from "./importSuiteFromBot";
import EditFramework from "./editFramework";
import ActionMenu from "./actionMenu";

interface ModalProps {
  title?: string;
  isSuiteModalOpen?: boolean;
  setIsSuiteModalOpen: (isSuiteModalOpen: boolean) => void;
  setIsEditSuiteSettingsModalOpen: (isEditSuiteSettingsModalOpen: boolean) => void;
  setSpecificSuite: (specificSuite: SuiteType | null) => void;
  selectedBot?: BotType | null;
}

interface SuiteCopyType {
  id: string;
  copyFromId: string;
  name: string;
  description?: string;
  default_baselines_enabled?: boolean;
}

interface ModalSuiteType {
  id: string;
  name: string;
  description?: string;
  default_success_criteria?: string;
  default_baselines_enabled?: boolean;
}

const EditSuite: React.FC<ModalProps> = ({
  title,
  selectedBot,
  isSuiteModalOpen,
  setIsSuiteModalOpen,
  setIsEditSuiteSettingsModalOpen,
  setSpecificSuite
}: ModalProps) => {
  const { suiteLists } = useContext(GlobalStateContext) as GlobalStateType;
  const [localSuiteLists, setLocalSuiteLists] = useState<ModalSuiteType[]>([]);

  const { updateSuite } = useUpdateSuite();
  const [isDeleteModal, setIsDeleteModal] = useState(false);
  const [isEditFrameworkModal, setIsEditFrameworkModal] = useState(false);
  const [selectedSuite, setSelectedSuite] = useState<ModalSuiteType | null>(null);

  const [isGenerateSuiteFromCSVModal, setIsGenerateSuiteFromCSVModal] = useState(false);
  const [isGenerationOnExistingSuite, setIsGenerationOnExistingSuite] = useState(false);
  const [isImportSuiteFromBotModal, setIsImportSuiteFromBotModal] = useState(false);
  const [isGenerateSuiteEligible, setIsGenerateSuiteEligible] = useState(false);

  const [suitesToDelete, setSuitesToDelete] = useState<ModalSuiteType[]>([]);
  const [suitesToEdit, setSuitesToEdit] = useState<ModalSuiteType[]>([]);
  const [suitesToCopy, setSuitesToCopy] = useState<SuiteCopyType[]>([]);
  const [suitesToAdd, setSuitesToAdd] = useState<ModalSuiteType[]>([]);

  const { addSuite, generateSuiteFromCSV, checkGenerateSuiteEligibility, importSuiteFromBot } = useAddSuite();
  const { deleteSuite } = useDeleteSuite();
  const { duplicateSuite } = useDuplicateSuite();

  // Hardcoded values after multi-tenancy removal - always grant full access
  const orgRole: string = "org:admin";
  const organization = null;

  useEffect(() => {
    if (selectedSuite) {
      setSpecificSuite(suiteLists.find((suite) => suite.id === selectedSuite.id) as SuiteType);
    }
  }, [selectedSuite]);

  useEffect(() => {
    setLocalSuiteLists(suiteLists.map((suite) => ({
      id: suite.id,
      name: suite.name,
      description: suite.description,
      default_success_criteria: suite.default_success_criteria,
      default_baselines_enabled: suite.default_baselines_enabled
    })));
  }, [suiteLists]);

  useEffect(() => {
    if (!selectedBot?.id) return;
    checkGenerateSuiteEligibility(selectedBot?.id).then((response) => {
      setIsGenerateSuiteEligible(response?.eligible);
    });
  }, [])

  const onGenerateSuiteFromCSVSubmit = (file: File, suiteName: string, suiteId?: string) => {
    if (!selectedBot?.id) return;
    generateSuiteFromCSV(selectedBot?.id, suiteName || `CSV Generated Suite (${file.name})`, file, suiteId);
    // close the modal
    setIsSuiteModalOpen(false);
  };

  const onImportSuiteFromBotSubmit = (selectedSuiteIds: string[], includeBaselines: boolean) => {
    if (!selectedBot?.id) return;
    // for each suite id, import the suite from the bot
    for (const suiteId of selectedSuiteIds) {
      importSuiteFromBot(suiteId, selectedBot.id, includeBaselines);
    }
    // close the modal
    setIsSuiteModalOpen(false);
  }

  const onSaveChanges = () => {
    if (!selectedBot?.id) return;

    // go through all suites needed to be added
    for (const suite of suitesToAdd) {
      // find the suite in localSuiteLists
      const suiteToAdd = localSuiteLists.find((s) => s.id === suite.id);
      if (suiteToAdd) {
        addSuite({
          bot_id: selectedBot.id,
          name: suiteToAdd.name,
          description: suiteToAdd.description,
        });
      }
    }

    // go through all suites needed to be edited
    for (const suite of suitesToEdit) {
      // find the suite in localSuiteLists
      const suiteToEdit = localSuiteLists.find((s) => s.id === suite.id);
      if (suiteToEdit) {
        updateSuite(suiteToEdit.id, {
          name: suiteToEdit.name,
          description: suiteToEdit.description,
        }, false);
      }
    }

    // go through all suites needed to be deleted
    for (const suite of suitesToDelete) {
      deleteSuite(suite.id);
    }

    // go through all suites needed to be copied
    for (const suite of suitesToCopy) {
      const suiteToCopy = localSuiteLists.find((s) => s.id === suite.id);
      if (suiteToCopy) {
        duplicateSuite(suite.copyFromId, suiteToCopy.name, suiteToCopy.description);
      }
    }
  }

  const handleUpdateSuite = (suite: ModalSuiteType) => {
    setLocalSuiteLists(localSuiteLists.map((s) => s.id === suite.id ? suite : s));
    // if suite exists in suitesToEdit do nothing
    if (suitesToEdit.some((s) => s.id === suite.id)) return;
    // if suite exists in suitesToAdd do nothing
    if (suitesToAdd.some((s) => s.id === suite.id)) return;
    // if suite exists in suitesToDelete do nothing
    if (suitesToDelete.some((s) => s.id === suite.id)) return;
    // if suite id exists in suitesToCopy do nothing
    if (suitesToCopy.some((s) => s.id === suite.id)) return;
    // otherwise add to suitesToEdit
    setSuitesToEdit([...suitesToEdit, suite]);
  }

  const handleAddSuite = () => {
    const id = uuidv4();
    const newSuite: ModalSuiteType = {
      id,
      name: "",
      default_baselines_enabled: false
    };
    setSuitesToAdd([...suitesToAdd, newSuite]);
    setLocalSuiteLists([...localSuiteLists, newSuite]);
  }

  const handleDeleteSuite = (suite: ModalSuiteType) => {
    // delete the suite from localSuiteLists
    setLocalSuiteLists(localSuiteLists.filter((s) => s.id !== suite.id));
    // if suite exists in suitesToEdit, remove it from suitesToEdit
    if (suitesToEdit.some((s) => s.id === suite.id)) {
      setSuitesToEdit(suitesToEdit.filter((s) => s.id !== suite.id));
    }
    // if suite exists in suitesToAdd, remove it from suitesToAdd
    if (suitesToAdd.some((s) => s.id === suite.id)) {
      setSuitesToAdd(suitesToAdd.filter((s) => s.id !== suite.id));
      return;
    }
    // if suite exists in suitesToCopy, remove it from suitesToCopy
    if (suitesToCopy.some((s) => s.id === suite.id)) {
      setSuitesToCopy(suitesToCopy.filter((s) => s.id !== suite.id));
      return;
    }
    // we should add it to suitesToDelete
    setSuitesToDelete([...suitesToDelete, suite]);
  }

  const handleCopySuite = (suite: ModalSuiteType) => {
    const id = uuidv4();
    const copiedSuite: SuiteCopyType = {
      id,
      copyFromId: suite.id,
      name: suite.name,
      description: suite.description,
      default_baselines_enabled: suite.default_baselines_enabled
    };
    setSuitesToCopy([...suitesToCopy, copiedSuite]);
    // add to localSuiteLists
    setLocalSuiteLists([...localSuiteLists, {
      id,
      name: suite.name,
      description: suite.description,
      default_baselines_enabled: suite.default_baselines_enabled
    }]);
  }


  return (
    <Dialog.Root open={isSuiteModalOpen} onOpenChange={setIsSuiteModalOpen}>
      <Dialog.Content maxWidth={"90vw"} maxHeight={"90vh"} aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] py-5 px-6 ">
            <p className="font-poppin text-black text-base font-semibold dark:text-white ">
              {title}
            </p>
          </div>
        </Dialog.Title>
        <div className="max-h-[70vh] overflow-auto">
          <div className="px-5 py-2">
            <Table.Root variant="surface" size={"2"}>
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeaderCell
                    style={{ width: "130px" }}
                    className="border-r border-[#d2cdcd] text-sm font-semibold dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30]"
                  >
                    Name
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    className="border-r border-[#d2cdcd] text-sm font-semibold dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30]"
                  >
                    Description
                  </Table.ColumnHeaderCell>
                  <Table.ColumnHeaderCell
                    style={{ width: "50px" }}
                    className="dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30]">
                  </Table.ColumnHeaderCell>
                </Table.Row>
              </Table.Header>

              <Table.Body>
                {localSuiteLists
                  ?.filter((suite) => !suitesToDelete.includes(suite))
                  .map((suite) => (
                    <Table.Row key={suite.id}>
                      <Table.Cell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b]">
                        <ResizableTextarea
                          placeholder="Enter name"
                          className="w-[90%] outline-none dark:bg-transparent"
                          name="name"
                          value={suite.name || ""}
                          onChange={(e) => { handleUpdateSuite({ ...suite, name: e.target.value }) }}
                          disabled={
                            orgRole === "org:viewer"
                          }
                        />
                      </Table.Cell>
                      <Table.Cell
                        className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] ">
                        <ResizableTextarea
                          value={suite.description || ""}
                          onChange={(e) => { handleUpdateSuite({ ...suite, description: e.target.value }) }}
                          placeholder="No description provided for this Suite"
                          disabled={
                            orgRole === "org:viewer"
                          }
                          name="description"
                        />
                      </Table.Cell>
                      <Table.Cell>
                        <div className="flex items-center justify-center h-full w-full ">
                          <ActionMenu
                            suite={suite}
                            isGenerateSuiteEligible={isGenerateSuiteEligible}
                            organization={organization}
                            orgRole={orgRole || ""}
                            suitesToAdd={suitesToAdd}
                            suitesToCopy={suitesToCopy}
                            setIsEditFrameworkModal={setIsEditFrameworkModal}
                            setIsEditSuiteSettingsModalOpen={setIsEditSuiteSettingsModalOpen}
                            setIsGenerateSuiteFromCSVModal={setIsGenerateSuiteFromCSVModal}
                            setIsGenerationOnExistingSuite={setIsGenerationOnExistingSuite}
                            setIsDeleteModal={setIsDeleteModal}
                            handleCopySuite={handleCopySuite}
                            setSelectedSuite={setSelectedSuite}
                          />
                        </div>
                      </Table.Cell>
                    </Table.Row>
                  ))}

                <Table.Row>
                  <Table.Cell
                    colSpan={6}
                    className="bg-[#FDFCFA] dark:bg-[#2a2d30] "
                  >
                    <button
                      className={`w-full py-1.5 flex items-center justify-center text-[#388aeb] ] disabled:text-[#adb1bd] disabled:font-medium disabled:cursor-not-allowed focus:outline-none`}
                      disabled={
                        orgRole === "org:viewer"
                      }
                      onClick={handleAddSuite}
                    >
                      + Add new blank Suite
                    </button>
                  </Table.Cell>
                </Table.Row>

                <Table.Row>
                  <Table.Cell
                    colSpan={6}
                    className="bg-[#FDFCFA] dark:bg-[#2a2d30] text-center"
                  >
                    <div className="flex w-full">
                      <div className="w-full border-[#d2cdcd] border-r">
                        <Tooltip.Provider skipDelayDuration={100}>
                          <Tooltip.Root delayDuration={100}>
                            <Tooltip.Trigger asChild>
                              <button
                                className={`py-1.5 flex items-center justify-center text-[#388aeb] disabled:text-[#adb1bd] disabled:font-medium disabled:cursor-not-allowed focus:outline-none ${!isGenerateSuiteEligible ? "mx-auto" : "w-full"}`}
                                disabled={
                                  organization !== null && orgRole === "org:viewer" || !isGenerateSuiteEligible
                                }
                                onClick={() => { setIsGenerateSuiteFromCSVModal(true); setIsGenerationOnExistingSuite(false); }}
                              >
                                <Sheet size={16} className="mr-1" />
                                <p>
                                  Add new Suite from CSV
                                </p>
                              </button>
                            </Tooltip.Trigger>
                            <Tooltip.Content className={`TooltipContent ${isGenerateSuiteEligible ? 'opacity-0' : ''}`}>
                              <p className={`text-white`}>
                                You must have at least 1 two-turn Test in this Bot to generate a Suite from CSV.
                              </p>
                            </Tooltip.Content>
                          </Tooltip.Root>
                        </Tooltip.Provider>
                      </div>
                      <div className="w-full">
                        <Tooltip.Provider skipDelayDuration={100}>
                          <Tooltip.Root delayDuration={100}>
                            <Tooltip.Trigger asChild>
                              <button
                                className={`py-1.5 flex items-center justify-center text-[#388aeb] disabled:text-[#adb1bd] disabled:font-medium disabled:cursor-not-allowed focus:outline-none ${!isGenerateSuiteEligible ? "mx-auto" : "w-full"}`}
                                disabled={
                                  organization !== null && orgRole === "org:viewer" || !isGenerateSuiteEligible
                                }
                                onClick={() => { setIsImportSuiteFromBotModal(true); }}
                              >
                                <Bot size={16} className="mr-1" />
                                <p>
                                  Import Suite from Bot
                                </p>
                              </button>
                            </Tooltip.Trigger>
                            <Tooltip.Content className={`TooltipContent ${isGenerateSuiteEligible ? 'opacity-0' : ''}`}>
                              <p className={`text-white`}>
                                You must have at least 1 two-turn Test in this Bot to import a Suite.
                              </p>
                            </Tooltip.Content>
                          </Tooltip.Root>
                        </Tooltip.Provider>

                      </div>
                    </div>
                  </Table.Cell>
                </Table.Row>
              </Table.Body>
            </Table.Root>
          </div>
        </div>

        <div className="flex p-3 items-center border-t border-[#f5f5f5] dark:border-[#434447]">
          <div className="mr-auto ml-2">
            {(suitesToEdit.length > 0 || suitesToDelete.length > 0 || suitesToAdd.length > 0 || suitesToCopy.length > 0) && (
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
                className="dark:text-white"
              >
                Cancel
              </CustomButton>
            </Dialog.Close>
            <Dialog.Close>
              <CustomButton
                onClick={onSaveChanges}
                color="blue"
                variant="solid"
                disabled={orgRole === "org:viewer"}
                isPrimary
              >
                Save changes
              </CustomButton>
            </Dialog.Close>
          </div>
        </div>

      </Dialog.Content>
      {isDeleteModal && (
        <DeleteModal
          onClick={() => {
            if (selectedSuite) {
              handleDeleteSuite(selectedSuite);
              setIsDeleteModal(false);
            }
          }}
          description={`Are you sure you want to delete ${selectedSuite?.name}? All associated Tests and historical run data will be permanently lost. This action cannot be undone.`}
          isDeleteModal={isDeleteModal}
          setIsDeleteModal={setIsDeleteModal}
          title={`Delete ${selectedSuite?.name} Suite`}
        />
      )}
      {isGenerateSuiteFromCSVModal && (
        <GenerateSuiteFromCSVModal
          isGenerateSuiteFromCSVModal={isGenerateSuiteFromCSVModal}
          setIsGenerateSuiteFromCSVModal={setIsGenerateSuiteFromCSVModal}
          onSubmit={onGenerateSuiteFromCSVSubmit}
          existingSuite={(isGenerationOnExistingSuite && selectedSuite) ? selectedSuite as SuiteType : undefined}
          interactionType={(selectedBot as BotType)?.interaction_type || "chat"}
        />
      )}
      {isImportSuiteFromBotModal && (
        <ImportSuiteFromBotModal
          isImportSuiteFromBotModal={isImportSuiteFromBotModal}
          setIsImportSuiteFromBotModal={setIsImportSuiteFromBotModal}
          onSubmit={onImportSuiteFromBotSubmit}
        />
      )}
      {isEditFrameworkModal && selectedSuite && (
        <EditFramework
          isEditFrameworkModal={isEditFrameworkModal}
          setIsEditFrameworkModal={setIsEditFrameworkModal}
          specificSuite={selectedSuite as SuiteType}
          specificSuiteId={selectedSuite.id}
        />
      )}
    </Dialog.Root>
  );
};

export default EditSuite;
