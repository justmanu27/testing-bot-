import { useState, useContext, useEffect } from "react";
import { GlobalStateContext } from "../../../globalState";
import { EnvironmentType, GlobalStateType } from "../../../utils/typesInterface";
import useAddSuite from "../../../hooks/useAddSuite";
import { handleExtensionButtonClick } from "../../../utils/extension";
import * as Tooltip from "@radix-ui/react-tooltip";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { Sheet, Disc } from "lucide-react";
import GenerateSuiteFromCSV from "../modals/generateSuiteFromCSV";
import { SuiteType } from "../../../utils/typesInterface";

export default function AddTestButton() {
  const [isGenerateSuiteFromCSVModal, setIsGenerateSuiteFromCSVModal] = useState(false);
  const [isRecordTestModal, setIsRecordTestModal] = useState(false);
  const [isCSVEleigible, setIsCSVEleigible] = useState<boolean>(false);

  // Hardcoded values after multi-tenancy removal - always grant full access
  const organization = null;
  const orgRole: string = "org:admin";

  const {
    selectedSuite,
    selectedBot,
    selectedEnvironment,
  } = useContext(GlobalStateContext) as GlobalStateType;
  const { checkGenerateSuiteEligibility, generateSuiteFromCSV } = useAddSuite();

  const onRecordTest = () => {
    handleExtensionButtonClick({
      type: "createTest",
      initialURL: (selectedEnvironment as any)?.url,
      suiteId: selectedSuite?.id,
    })
  }

  const onSubmitGenerateSuiteFromCSV = (file: File, suiteName: string, suiteId?: string) => {
    if (!selectedBot?.id) return;
    generateSuiteFromCSV(selectedBot?.id, suiteName || `CSV Generated Suite (${file.name})`, file, suiteId);
  }

  const onClickGenerateSuiteFromCSV = () => {
    if (!isCSVEleigible) return;
    setIsGenerateSuiteFromCSVModal(true);
    setIsRecordTestModal(false);
  }


  useEffect(() => {
    // if interaction type is phone, bypass as true
    if ((selectedEnvironment as EnvironmentType)?.interaction_type === "phone") {
      setIsCSVEleigible(true);
      return;
    }

    if (!isCSVEleigible && selectedBot?.id && isRecordTestModal) {
      checkGenerateSuiteEligibility(selectedBot?.id).then((response) => {
        setIsCSVEleigible(response?.eligible);
      });
    }
  }, [isRecordTestModal]);

  return (
    <>
      <DropdownMenu.Root open={isRecordTestModal} onOpenChange={setIsRecordTestModal}>
        <DropdownMenu.Trigger asChild>
          <button className={`
          flex items-center px-2 py-1 rounded-md border cursor-pointer text-sm min-w-[140px] justify-center border-[#a0a0a0]
          hover:bg-[#f0f0f0] dark:hover:bg-[#434447] data-[state=open]:bg-[#f0f0f0] dark:data-[state=open]:bg-[#434447] transition-all duration-100 outline-none
          ${orgRole === "org:viewer" ? "opacity-50 cursor-not-allowed" : ""}
          `}
          >
            Add Test
          </button>
        </DropdownMenu.Trigger>

        <DropdownMenu.Portal>
          <DropdownMenu.Content className="flex flex-col p-1 text-black border border-[#a0a0a0] text-sm bg-white dark:bg-black dark:text-white rounded-md" sideOffset={5} align="end">
            <DropdownMenu.Item className="flex items-center gap-4 outline-none hover:bg-[#f0f0f0] dark:hover:bg-[#434447] p-2 px-4 transition-all duration-100 cursor-pointer rounded-md" onClick={() => { onRecordTest(); setIsRecordTestModal(false); }}>
              Record in Browser <div className="ml-auto"><Disc size={16} /></div>
            </DropdownMenu.Item>
            <DropdownMenu.Separator className="DropdownMenuSeparator bg-black/30" />
            <DropdownMenu.Item className={`
            flex items-center gap-4 outline-none p-2 px-4 transition-all duration-100 rounded-md
            ${!isCSVEleigible ? "cursor-not-allowed" : "cursor-pointer hover:bg-[#f0f0f0] dark:hover:bg-[#434447] "}
            `}
              onClick={onClickGenerateSuiteFromCSV}
            >
              <Tooltip.Provider skipDelayDuration={100}>
                <Tooltip.Root delayDuration={100}>
                  <Tooltip.Trigger>
                    <div className={`flex items-center gap-4 ${!isCSVEleigible ? "opacity-50 cursor-not-allowed" : ""}`}>
                      Add from a CSV File <div className="ml-auto"><Sheet size={16} /></div>
                    </div>
                  </Tooltip.Trigger>
                  <Tooltip.Content sideOffset={10} className={`TooltipContent ${isCSVEleigible ? 'opacity-0' : ''}`}>
                    <p className={`text-white`}>
                      You must have at least 1 two-turn Test in this Bot to import from CSV.
                    </p>
                    <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                  </Tooltip.Content>
                </Tooltip.Root>
              </Tooltip.Provider>

            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      {isGenerateSuiteFromCSVModal && (
        <GenerateSuiteFromCSV
          isGenerateSuiteFromCSVModal={isGenerateSuiteFromCSVModal}
          setIsGenerateSuiteFromCSVModal={setIsGenerateSuiteFromCSVModal}
          onSubmit={onSubmitGenerateSuiteFromCSV}
          existingSuite={selectedSuite as SuiteType}
          interactionType={(selectedEnvironment as EnvironmentType)?.interaction_type || "chat"}
        />
      )}
    </>
  )
}