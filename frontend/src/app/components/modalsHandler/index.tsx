import EditBot from "../modals/editBot";
import EditSuite from "../modals/editSuite";
import EditEnvironment from "../modals/editEnvironment";
import TestResultModal from "../modals/testResult";
import EditTestModal from "../modals/editTest";
import EditVariantModal from "../modals/editVariant";
import EditBaselineModal from "../modals/editBaseline";
import { useContext, useState, useEffect } from "react";
import { GlobalStateContext } from "../../../globalState";
import { GlobalStateType, SuiteType } from "../../../utils/typesInterface";
import SuiteRunResult from "../modals/suiteRunResult";
import EditIndividualSuite from "../modals/editIndividualSuite";

interface ModalsHandlerProps {
  isBotsModalOpen: boolean;
  setIsBotsModalOpen: (isBotsModalOpen: boolean) => void;
  isSuiteModalOpen: boolean;
  setIsSuiteModalOpen: (isSuiteModalOpen: boolean) => void;
  isEnvironmentModalOpen: boolean;
  setIsEnvironmentModalOpen: (isEnvironmentModalOpen: boolean) => void;
  isTestResultModalOpen: boolean;
  setIsTestResultModalOpen: (isTestResultModalOpen: boolean) => void;
  isEditTestModalOpen: boolean;
  setIsEditTestModalOpen: (isEditTestModalOpen: boolean) => void;
  isEditVariantModalOpen: boolean;
  setIsEditVariantModalOpen: (isEditVariantModalOpen: boolean) => void;
  isEditBaselineModalOpen: boolean;
  setIsEditBaselineModalOpen: (isEditBaselineModalOpen: boolean) => void;
  isSuiteRunResultModalOpen: boolean;
  setIsSuiteRunResultModalOpen: (isSuiteRunResultModalOpen: boolean) => void;
  isEditSuiteSettingsModalOpen: boolean;
  setIsEditSuiteSettingsModalOpen: (isEditSuiteSettingsModalOpen: boolean) => void;
}

export default function ModalsHandler({
  isBotsModalOpen,
  setIsBotsModalOpen,
  isSuiteModalOpen,
  setIsSuiteModalOpen,
  isEnvironmentModalOpen,
  setIsEnvironmentModalOpen,
  isTestResultModalOpen,
  setIsTestResultModalOpen,
  isEditTestModalOpen,
  setIsEditTestModalOpen,
  isEditVariantModalOpen,
  setIsEditVariantModalOpen,
  isEditBaselineModalOpen,
  setIsEditBaselineModalOpen,
  isSuiteRunResultModalOpen,
  setIsSuiteRunResultModalOpen,
  isEditSuiteSettingsModalOpen,
  setIsEditSuiteSettingsModalOpen
}: ModalsHandlerProps) {

  const {
    selectedBot,
    selectedSuite,
    suiteLists,
    selectedTestId,
    selectedBaselineId,
  } = useContext(GlobalStateContext) as GlobalStateType;

  const [specificSuite, setSpecificSuite] = useState<SuiteType | null>(null);

  useEffect(() => {
    if (selectedSuite) {
      setSpecificSuite(suiteLists.find((suite) => suite.id === selectedSuite?.id) as SuiteType);
    }
  }, [selectedSuite]);


  return (
    <div>
      {isBotsModalOpen && (
        <EditBot
          isBotsModalOpen={isBotsModalOpen}
          setIsBotsModalOpen={setIsBotsModalOpen}
          title="Add / Modify Bots"
        />
      )}

      {isSuiteModalOpen && (
        <EditSuite
          isSuiteModalOpen={isSuiteModalOpen}
          setIsSuiteModalOpen={setIsSuiteModalOpen}
          setIsEditSuiteSettingsModalOpen={setIsEditSuiteSettingsModalOpen}
          setSpecificSuite={setSpecificSuite}
          selectedBot={selectedBot}
          title={`Add / Modify Suites for ${selectedBot?.name}`}
        />
      )}

      {isEditSuiteSettingsModalOpen && specificSuite && (
        <EditIndividualSuite
          isEditIndividualSuiteModal={isEditSuiteSettingsModalOpen}
          setIsEditIndividualSuiteModal={setIsEditSuiteSettingsModalOpen}
          specificSuite={specificSuite}
        />
      )}

      {isEnvironmentModalOpen && (
        <EditEnvironment
          selectedBot={selectedBot}
          setIsEnvironmentModalOpen={setIsEnvironmentModalOpen}
          isEnvironmentModalOpen={isEnvironmentModalOpen}
          title={`Add / Modify Environments for ${selectedBot?.name}`}
        />
      )}

      {isTestResultModalOpen && (
        <TestResultModal
          isTestResultModal={isTestResultModalOpen}
          setIsTestResultModal={setIsTestResultModalOpen}
          setIsEditTestModal={setIsEditTestModalOpen}
          setIsEditSuiteSettingsModal={setIsEditSuiteSettingsModalOpen}
          setIsEditVariantModal={setIsEditVariantModalOpen}
          setIsEditBaselineModal={setIsEditBaselineModalOpen}
        />
      )}

      {isEditTestModalOpen && selectedTestId && (
        <EditTestModal
          isEditTestModal={isEditTestModalOpen}
          isEditVariantModal={isEditVariantModalOpen}
          setIsEditTestModal={setIsEditTestModalOpen}
          setIsEditVariantModal={setIsEditVariantModalOpen}
          setIsEditBaselineModal={setIsEditBaselineModalOpen}
        />
      )}

      {isEditBaselineModalOpen && selectedBaselineId && (
        <EditBaselineModal
          isEditBaselineModal={isEditBaselineModalOpen}
          setIsEditBaselineModal={setIsEditBaselineModalOpen}
        />
      )}

      {isEditVariantModalOpen && (
        <EditVariantModal
          isEditVariantModal={isEditVariantModalOpen}
          setIsEditVariantModal={setIsEditVariantModalOpen}
        />
      )}

      {isSuiteRunResultModalOpen && (
        <SuiteRunResult
          isSuiteRunResultModal={isSuiteRunResultModalOpen}
          setIsSuiteRunResultModal={setIsSuiteRunResultModalOpen}
          isTestResultModalOpen={isTestResultModalOpen}
          setIsTestResultModalOpen={setIsTestResultModalOpen}
        />
      )}
    </div>
  );
}