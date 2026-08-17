import { EvaluationType, BaselineType, TestType } from "../../../../../utils/typesInterface";
import { ScanEye, Download, Pencil, Ellipsis, AudioLines } from "lucide-react";
import * as Tooltip from "@radix-ui/react-tooltip";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { GlobalStateContext } from "../../../../../globalState";
import { GlobalStateType } from "../../../../../utils/typesInterface";
import { useContext } from "react";


interface ActionMenuProps {
  selectedEvaluation: EvaluationType;
  selectedBaseline: BaselineType;
  baselines: BaselineType[];
  test: TestType;
  variantId: string;
  setIsViewReplayDetailsModal: (isViewReplayDetailsModal: boolean) => void;
  setIsEditBaselineModal: (isEditBaselineModal: boolean) => void;
  setIsEditTestModal: (isEditTestModal: boolean) => void;
  setIsEditSuiteSettingsModal: (isEditSuiteSettingsModal: boolean) => void;
  setIsEditVariantModal: (isEditVariantModal: boolean) => void;
  setIsEditFrameworkModal: (isEditFrameworkModal: boolean) => void;
}

export default function ActionMenu({
  selectedEvaluation,
  selectedBaseline,
  baselines,
  test,
  variantId,
  setIsViewReplayDetailsModal,
  setIsEditBaselineModal,
  setIsEditTestModal,
  setIsEditVariantModal,
  setIsEditFrameworkModal,
  setIsEditSuiteSettingsModal
}: ActionMenuProps): JSX.Element {
  const {
    setSelectedTestId,
    setSelectedVariantId,
    setSelectedBaselineId,
    selectedSuite,
  } = useContext(GlobalStateContext) as GlobalStateType;

  const downloadJson = (jsonData: unknown, fileName: string, fallBackHTML: string) => {
    if (!jsonData || Object.keys(jsonData).length === 0) {
      // Download HTML fallback if JSON is empty/undefined
      const formattedHTML = JSON.stringify(fallBackHTML, null, 2);
      const blob = new Blob([formattedHTML], { type: "text/html" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${fileName}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } else {
      // Download formatted JSON
      const formattedJSON = JSON.stringify(jsonData, null, 2);
      const blob = new Blob([formattedJSON], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${fileName}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  };

  const options = [
    {
      label: `View ${selectedEvaluation?.interaction_type === "phone" ? "Audio Replay" : "Screenshots"}`,
      icon: selectedEvaluation?.interaction_type === "phone" ? <AudioLines size={14} /> : <ScanEye size={14} />,
      disabled: selectedEvaluation?.interaction_type === "phone" ? !selectedEvaluation?.transcript_recording_id : !selectedEvaluation?.screenshots?.length,
      disabledText: `No ${selectedEvaluation?.interaction_type === "phone" ? "audio replay" : "screenshots"} available`,
      onClick: () => {
        setIsViewReplayDetailsModal(true);
      }
    },
    {
      label: "Separator"
    },
    {
      label: "Download Conversation",
      icon: <Download size={14} />,
      disabled: false,
      disabledText: "No conversation available",
      onClick: () => {
        downloadJson(selectedEvaluation.conversation_json, "Evaluation Conversation", selectedEvaluation.html_blob)
      }
    },
    {
      label: "Download Baseline",
      icon: <Download size={14} />,
      disabled: !test?.baselines_enabled,
      disabledText: "No Baseline available",
      onClick: () => {
        const findBaseline = baselines.find((baseline) => baseline?.id === selectedBaseline?.id);
        if (findBaseline) {
          downloadJson(findBaseline.conversation_json, findBaseline.name, findBaseline.html_blob);
        }
      }
    },
    {
      label: "Separator"
    },
    {
      label: "Edit Framework",
      icon: <Pencil size={13} />,
      disabled: false,
      disabledText: "No Framework available",
      onClick: () => {
        setIsEditFrameworkModal(true);
      }
    },
    {
      label: "Edit Suite",
      icon: <Pencil size={13} />,
      disabled: !selectedSuite,
      disabledText: "No Suite available",
      onClick: () => {
        setIsEditSuiteSettingsModal(true);
      }
    },
    {
      label: "Edit Test",
      icon: <Pencil size={13} />,
      disabled: false,
      disabledText: "No Test available",
      onClick: () => {
        setSelectedTestId(test.id);
        setIsEditTestModal(true);
      }
    },
    {
      label: "Edit Baseline",
      icon: <Pencil size={13} />,
      disabled: false,
      disabledText: "No Baseline available",
      onClick: () => {
        setSelectedTestId(test.id);
        setSelectedBaselineId(selectedBaseline.id);
        setIsEditBaselineModal(true);
      }
    },
    {
      label: "Edit Variant",
      icon: <Pencil size={13} />,
      disabled: false,
      disabledText: "No Variant available",
      onClick: () => {
        setSelectedTestId(test.id);
        setSelectedVariantId(variantId);
        setIsEditVariantModal(true);
      }
    },
  ]

  return (
    <DropdownMenu.Root modal={true}>
      <DropdownMenu.Trigger asChild>
        <button 
          className="ml-auto opacity-60 hover:opacity-100 duration-200 transition-all" 
          aria-label="Customise options"
        >
          <Ellipsis size={20} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content autoFocus={false} className="DropdownMenuContent flex flex-col gap-1 text-black border border-[#f0f0f0] py-2 text-xs" sideOffset={5} align="end" aria-describedby={undefined}>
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
              <DropdownMenu.Item className="DropdownMenuItem hover:bg-[#D6E6F7] px-3 py-4 transition-all duration-100 cursor-pointer" key={index} onClick={option.onClick}>
                {option.label} <div className="RightSlot">{option.icon}</div>
              </DropdownMenu.Item>
            ))))}
          <DropdownMenu.Arrow className="DropdownMenuArrow" />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
};