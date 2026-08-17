import { SuiteType } from "../../../../../utils/typesInterface";
import { BrainCog, CopyPlus, Sheet, Bot, Settings, Trash, Ellipsis } from "lucide-react";
import * as Tooltip from "@radix-ui/react-tooltip";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";

interface Organization {
  id: string;
  name: string;
  slug?: string;
}

interface ActionMenuProps {
  suite: SuiteType;
  isGenerateSuiteEligible: boolean;
  organization: Organization | null;
  orgRole: string;
  suitesToAdd: SuiteType[];
  suitesToCopy: SuiteType[];
  setIsEditFrameworkModal: (isEditFrameworkModal: boolean) => void;
  setIsEditSuiteSettingsModalOpen: (isEditSuiteSettingsModalOpen: boolean) => void;
  setIsGenerateSuiteFromCSVModal: (isGenerateSuiteFromCSVModal: boolean) => void;
  setIsGenerationOnExistingSuite: (isGenerationOnExistingSuite: boolean) => void;
  setIsDeleteModal: (isDeleteModal: boolean) => void;
  handleCopySuite: (suite: SuiteType) => void;
  setSelectedSuite: (suite: SuiteType) => void;
}

export default function ActionMenu({
  suite,
  isGenerateSuiteEligible,
  organization,
  orgRole,
  suitesToAdd,
  suitesToCopy,
  setIsEditFrameworkModal,
  setIsEditSuiteSettingsModalOpen,
  setIsGenerateSuiteFromCSVModal,
  setIsGenerationOnExistingSuite,
  setIsDeleteModal,
  handleCopySuite,
  setSelectedSuite
}: ActionMenuProps): JSX.Element {
  const options = [
    {
      label: "Evaluation Framework",
      icon: <BrainCog size={14} />,
      disabled: suitesToAdd.some((s) => s.id === suite.id) || suitesToCopy.some((s) => s.id === suite.id),
      disabledText: "Cannot edit framework for new or copied suites",
      onClick: () => {
        setSelectedSuite(suite);
        setIsEditFrameworkModal(true);
      }
    },
    {
      label: "Suite Settings",
      icon: <Settings size={14} />,
      disabled: suitesToAdd.some((s) => s.id === suite.id) || suitesToCopy.some((s) => s.id === suite.id),
      disabledText: "Cannot edit settings for new or copied suites",
      onClick: () => {
        setSelectedSuite(suite);
        setIsEditSuiteSettingsModalOpen(true);
      }
    },
    {
      label: "Copy Suite",
      icon: <CopyPlus size={14} />,
      disabled: (organization !== null && orgRole === "org:viewer") || suitesToCopy.some((s) => s.id === suite.id) || suitesToAdd.some((s) => s.id === suite.id),
      disabledText: "Cannot copy suite",
      onClick: () => {
        handleCopySuite(suite);
      }
    },
    {
      label: "Add Tests from CSV",
      icon: <Sheet size={14} />,
      disabled: (organization !== null && orgRole === "org:viewer") || !isGenerateSuiteEligible || suitesToAdd.some((s) => s.id === suite.id) || suitesToCopy.some((s) => s.id === suite.id),
      disabledText: !isGenerateSuiteEligible ? "You must have at least 1 two-turn Test in this Bot to add from CSV" : "Cannot add tests to new or copied suites",
      onClick: () => {
        setSelectedSuite(suite);
        setIsGenerateSuiteFromCSVModal(true);
        setIsGenerationOnExistingSuite(true);
      }
    },
    {
      label: "Separator"
    },
    {
      label: "Delete Suite",
      icon: <Trash size={14} />,
      disabled: organization !== null && orgRole === "org:viewer",
      disabledText: "Cannot delete suite",
      onClick: () => {
        setSelectedSuite(suite);
        setIsDeleteModal(true);
      }
    }
  ];

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button className="opacity-60 hover:opacity-100 duration-200 transition-all" aria-label="Customise options">
          <Ellipsis size={20} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content 
          className="DropdownMenuContent flex flex-col gap-1 text-black border border-[#f0f0f0] py-2 text-xs" 
          sideOffset={5} 
          align="end" 
          aria-describedby={undefined}
        >
          {options.map((option, index) => (
            option.label === "Separator" ? (
              <DropdownMenu.Separator className="DropdownMenuSeparator bg-black/30" key={index} />
            ) : (option.disabled ? (
              <Tooltip.Provider skipDelayDuration={100} key={index}>
                <Tooltip.Root delayDuration={100}>
                  <Tooltip.Trigger asChild>
                    <DropdownMenu.Item className="DropdownMenuItem hover:bg-[#D6E6F7]/50 px-3 py-4 transition-all duration-100 cursor-pointer opacity-50">
                      {option.label} <div className="RightSlot">{option.icon}</div>
                    </DropdownMenu.Item>
                  </Tooltip.Trigger>
                  <Tooltip.Content className="TooltipContent text-xs bg-black text-white" side="top" sideOffset={5}>
                    {option.disabledText}
                  </Tooltip.Content>
                </Tooltip.Root>
              </Tooltip.Provider>
            ) : (
              <DropdownMenu.Item 
                className={`DropdownMenuItem ${option.label === "Delete Suite" ? "hover:bg-danger/40" : "hover:bg-[#D6E6F7]"} px-3 py-4 transition-all duration-100 cursor-pointer`} 
                key={index} 
                onClick={option.onClick}
              >
                {option.label} <div className="RightSlot">{option.icon}</div>
              </DropdownMenu.Item>
            ))))}
          <DropdownMenu.Arrow className="DropdownMenuArrow" />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
};