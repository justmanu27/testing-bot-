import { Dialog, Flex } from "@radix-ui/themes";
import React, {
  useCallback,
  useContext,
  useEffect,
  useState
} from "react";
import * as RadioGroup from "@radix-ui/react-radio-group";
import { GlobalStateType, EnvironmentType, SuiteType } from "../../../../utils/typesInterface";
import { GlobalStateContext } from "../../../../globalState";
import useUpdateSuite from "../../../../hooks/useUpdateSuite";
import _ from "lodash";
import useSpecificSuiteRun from "../../../../hooks/useSpecificSuiteRuns";
import "react-loading-skeleton/dist/skeleton.css";
import useSpecificSuite from "../../../../hooks/useSpecificSuite";
import { configOption } from "../../../../utils/common";
import CustomSelect from "../../../../elements/select";
import CustomButton from "../../../../elements/button";
import CustomInput from "../../../../elements/input";
import Skeleton from "react-loading-skeleton";
import { CircleHelp } from "lucide-react";
import * as Tooltip from "@radix-ui/react-tooltip";

interface ModalProps {
  title: string;
  isComparisonModalOpen?: boolean;
  setIsComparisonModalOpen: (isComparisonModalOpen: boolean) => void;
  setSelectedEnvironment: (environment: EnvironmentType | null) => void;
  selectedEnvironment: EnvironmentType | null;
  setSelectedSuite: (suite: SuiteType | null) => void;
  selectedSuite: SuiteType | null;
}

const ConfigureComparisonModal: React.FC<ModalProps> = ({
  title,
  isComparisonModalOpen,
  setIsComparisonModalOpen,
  selectedEnvironment,
  setSelectedEnvironment,
  selectedSuite,
  setSelectedSuite,
}: ModalProps) => {
  const { environmentLists, suiteLists } = useContext(GlobalStateContext) as GlobalStateType;
  const { updateSuite } = useUpdateSuite();
  const { fetchSpecificSuiteRuns, error, setError, success } = useSpecificSuiteRun();
  const { fetchSpecificSuite, setSpecificSuiteData, specificSuiteData, isLoading } = useSpecificSuite();
  const [thesholdPercent, setThesholdPercent] = useState<number | null>(null);
  const [thesholdSeconds, setThesholdSeconds] = useState<number | null>(null);

  const handleRadioButton = (value: string) => {
    setSpecificSuiteData((prevState) => ({
      ...prevState,
      reporting_comparison_configuration: value,
    }));
  };

  const handleSave = () => {
    let updateData = {};
    switch (specificSuiteData?.reporting_comparison_configuration) {
      case "most_recent_same_environment":
        updateData = {
          reporting_comparison_configuration:
            specificSuiteData?.reporting_comparison_configuration,
        };
        break;
      case "most_recent_different_environment":
        updateData = {
          reporting_comparison_environment_id: selectedEnvironment?.id,
          reporting_comparison_configuration:
            "most_recent_different_environment",
        };
        break;
      case "specific_suite_run":
        updateData = {
          reporting_comparison_suite_run_id:
            specificSuiteData?.reporting_comparison_suite_run_id,
          reporting_comparison_configuration: "specific_suite_run",
        };
        break;
    }

    updateData = {
      ...updateData,
      reporting_performance_threshold_percent: thesholdPercent,
      reporting_performance_threshold_seconds: thesholdSeconds,
    };

    if (selectedSuite?.id) {
      updateSuite(selectedSuite.id, updateData, false);
    }
  };

  const handleChange = useCallback(
    _.debounce((val: string) => {
      if (val === "") {
        setError(false);
        return;
      }
      fetchSpecificSuiteRuns(val);
    }, 500),
    []
  );

  useEffect(() => {
    if (!selectedSuite?.id) return;
    fetchSpecificSuite(selectedSuite?.id);
  }, [selectedSuite]);

  const handleInputChange = (val: string) => {
    handleChange(val);
    setSpecificSuiteData((prevState) => ({
      ...prevState,
      reporting_comparison_suite_run_id: val,
    }));
  };

  useEffect(() => {
    setSelectedEnvironment(
      environmentLists.find(
        (env) =>
          env.id === specificSuiteData?.reporting_comparison_environment_id
      ) || null
    );
    setThesholdPercent(specificSuiteData?.reporting_performance_threshold_percent);
    setThesholdSeconds(specificSuiteData?.reporting_performance_threshold_seconds);
  }, [specificSuiteData]);

  return (
    <Dialog.Root
      open={isComparisonModalOpen}
      onOpenChange={setIsComparisonModalOpen}
    >
      <Dialog.Content maxWidth={"60vw"} className="" aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] py-5 px-6 ">
            <p className="font-poppin text-black text-base font-semibold dark:text-white ">
              {title}
            </p>
          </div>
        </Dialog.Title>

        <div className="bg-primary p-4 rounded-lg flex items-center mx-4 mt-4">
          <p className="text-black font-normal text-sm">
            These settings are specific to this Suite ({selectedSuite?.name}), and updating these settings
            will reflect changes for all future and existing Suite Run Reports.
          </p>
        </div>

        {isLoading ? (
          <div className="p-4">
            <Skeleton height={300} width={"100%"} />
          </div>
        ) : (
          <div>
            <div className="px-5 pt-4 pb-6">
              <div className="text-md font-semibold text-black dark:text-white pb-4 flex items-center gap-2">
                <span>Comparison Report</span>
                <Tooltip.Provider>
                  <Tooltip.Root delayDuration={0}>
                    <Tooltip.Trigger>
                      <CircleHelp size={16} className="text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white transition-all duration-200 cursor-pointer" />
                    </Tooltip.Trigger>
                    <Tooltip.Content className="TooltipContent bg-black text-white p-3 rounded-md flex items-center gap-2 text-xs font-normal max-w-[400px] text-center" sideOffset={10}>
                      Configure how the Comparison Report is chosen for all Suite Run Reports for {selectedSuite?.name}
                    </Tooltip.Content>
                  </Tooltip.Root>
                </Tooltip.Provider>
              </div>
              <RadioGroup.Root
                className="flex flex-col gap-5"
                onValueChange={(value) => handleRadioButton(value)}
                value={specificSuiteData?.reporting_comparison_configuration}
              >
                <div className="flex gap-3">
                  <div className="flex mt-0.5 items-start">
                    <RadioGroup.Item
                      className="bg-white dark:bg-black w-[16px] h-[16px] border dark:border-[#434447] border-[#d9d9d9] rounded-full  hover:bg-[#f0f0f0]  focus:border-[#388aeb] outline-none cursor-default"
                      value={configOption?.most_recent_same_environment}
                      id="r1"
                    >
                      <RadioGroup.Indicator className="flex items-center justify-center w-full h-full relative  after:w-[8px] after:h-[8px] after:rounded-full after:bg-[#388aeb]" />
                    </RadioGroup.Item>
                  </div>
                  <div className="flex flex-col">
                    <label
                      className="text-black font-poppin text-sm font-normal dark:text-white"
                      htmlFor="r1"
                    >
                      Most Recent on Same Environment
                    </label>
                    {specificSuiteData?.reporting_comparison_configuration === "most_recent_same_environment" && (
                      <p className="font-poppin mt-1.5 text-sm font-normal leading-[22px] text-[#909193]">
                        All Suite Runs for suite{" "}
                        <span className="font-semibold">My Suite</span> will be
                        compared to the most recent Suite Run on
                        <span className="font-semibold"> the same </span>
                        Environment.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex  gap-3">
                  <div className="flex items-start  mt-0.5">
                    <RadioGroup.Item
                      className="bg-white dark:bg-black  w-[16px] h-[16px] border dark:border-[#434447] border-[#d9d9d9] rounded-full  hover:bg-violet3  focus:border focus:border-[#388aeb] outline-none cursor-default"
                      value={configOption?.most_recent_different_environment}
                      id="r2"
                    >
                      <RadioGroup.Indicator className="flex items-center justify-center w-full h-full relative after:content-['']  after:w-[8px] after:h-[8px] after:rounded-full after:bg-[#388aeb]" />
                    </RadioGroup.Item>
                  </div>
                  <div className="flex flex-col">
                    <label
                      className="text-black font-poppin  text-sm font-normal dark:text-white"
                      htmlFor="r2"
                    >
                      Most Recent on Specific Environment
                    </label>
                    {specificSuiteData?.reporting_comparison_configuration === "most_recent_different_environment" && (
                      <>
                        <p className="font-poppin my-2  text-sm font-normal leading-[22px] text-[#909193]">
                          All Suite Runs for suite{" "}
                          <span className="font-semibold">My Suite</span> will be
                          compared to the most recent Suite Run on a
                          <span className="font-semibold"> different </span>
                          Environment.
                        </p>
                        <div className="w-1/2">
                          <CustomSelect
                            isAddedBtn={false}
                            disabled={
                              specificSuiteData?.reporting_comparison_configuration !==
                              "most_recent_different_environment"
                            }
                            placeholder="Select Environment"
                            selectedValue={environmentLists?.find(
                              (env) => env?.id === selectedEnvironment?.id
                            )}
                            options={environmentLists || []}
                            onSelectChange={(selectedOption) => {
                              const fullEnv = environmentLists?.find(e => e.id === selectedOption.id) || null;
                              setSelectedEnvironment(fullEnv);
                            }}
                          />
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex  gap-3">
                  <div className="flex items-start  mt-0.5">
                    <RadioGroup.Item
                      className="bg-white dark:bg-black w-[16px] h-[16px] border dark:border-[#434447] border-[#d9d9d9] rounded-full  hover:bg-violet3  focus:border focus:border-[#388aeb] outline-none cursor-default"
                      value={configOption?.specific_suite_run}
                      id="r3"
                    >
                      <RadioGroup.Indicator className="flex items-center justify-center w-full h-full relative after:content-['']  after:w-[8px] after:h-[8px] after:rounded-full after:bg-[#388aeb]" />
                    </RadioGroup.Item>
                  </div>
                  <div className="flex flex-col">
                    <label
                      className="text-black font-poppin text-sm font-normal dark:text-white"
                      htmlFor="r3"
                    >
                      Specific Suite Run
                    </label>
                    {specificSuiteData?.reporting_comparison_configuration === "specific_suite_run" && (
                      <>
                        <p className="font-poppin my-2 text-sm font-normal leading-[22px] text-[#909193]">
                          All Suite Runs for suite{" "}
                          <span className="font-semibold">My Suite</span> will be
                          compared to a specific Suite Run.
                        </p>
                        <CustomInput
                          value={specificSuiteData?.reporting_comparison_suite_run_id}
                          className={`dark:bg-transparent h-[32px] ${error
                            ? " outline-none focus:border-none border border-danger text-danger"
                            : null
                            } ${success
                              ? " outline-none border border-success focus:border-none  "
                              : null
                            } `}
                          onChange={(val) => {
                            handleInputChange(val);
                          }}
                          type="text"
                          disabled={
                            specificSuiteData?.reporting_comparison_configuration !==
                            "specific_suite_run"
                          }
                          placeholder="Enter Suite Run ID"
                        />
                        <span className={`text-xs mt-0.5  ${error && "text-danger"}`}>
                          {error && "Suite Run ID is not valid"}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </RadioGroup.Root>
            </div>

            <div className="px-5 pt-4 pb-6">
              <div className="text-md font-semibold text-black dark:text-white pb-4 flex items-center gap-2">
                <span>Performance Threshold</span>
                <Tooltip.Provider>
                  <Tooltip.Root delayDuration={0}>
                    <Tooltip.Trigger>
                      <CircleHelp size={16} className="text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white transition-all duration-200 cursor-pointer" />
                    </Tooltip.Trigger>
                    <Tooltip.Content className="TooltipContent bg-black text-white p-3 rounded-md flex items-center gap-2 text-xs font-normal max-w-[400px] text-center" sideOffset={10}>
                      Configure the threshold for detecting Test Run performance issues (X% worse than comparison AND at least Y seconds slower)
                    </Tooltip.Content>
                  </Tooltip.Root>
                </Tooltip.Provider>
              </div>
              <div className="flex gap-5 w-full">
                <div className="w-full">
                  <label className="text-black font-poppin text-sm font-normal dark:text-white">
                    Performance Threshold Percentage (%)
                  </label>
                  <CustomInput
                    value={thesholdPercent ? String(thesholdPercent * 100) : ""}
                    onChange={(val) => {
                      setThesholdPercent(Number(val) / 100);
                    }}
                    type="text"
                  />
                </div>
                <div className="w-full">
                  <label className="text-black font-poppin text-sm font-normal dark:text-white">
                    Performance Threshold Duration (seconds)
                  </label>
                  <CustomInput
                    value={thesholdSeconds ? String(thesholdSeconds) : ""}
                    onChange={(val) => {
                      setThesholdSeconds(Number(val));
                    }}
                    type="text"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="border-t border-[#f5f5f5] dark:border-t  dark:border-[#434447]">
          <Flex gap="3" py={"3"} px={"3"} justify="end">
            <Dialog.Close>
              <CustomButton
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
                isPrimary
                disabled={error}
              >
                Save changes
              </CustomButton>
            </Dialog.Close>
          </Flex>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
};

export default ConfigureComparisonModal;
