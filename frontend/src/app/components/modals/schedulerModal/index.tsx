import { Dialog, Flex } from "@radix-ui/themes";
import React, { useState, useContext, useEffect, useMemo } from "react";
import CustomButton from "../../../../elements/button";
import { EnvironmentType, SuiteType } from "../../../../utils/typesInterface";
import * as RadioGroup from "@radix-ui/react-radio-group";
import * as Select from "@radix-ui/react-select";
import useSuiteRuns from "../../../../hooks/useSuiteRuns";
import { GlobalStateContext } from "../../../../globalState";
import { GlobalStateType } from "../../../../utils/typesInterface";
import { ChevronDown } from "lucide-react";
import moment from "moment-timezone";
import { convertCronToVariables, cronRadioOptions } from "../../../../utils/common";

interface ModalProps {
  isSchedulerModal: boolean;
  setIsSchedulerModal: (isSchedulerModal: boolean) => void;
  suite: SuiteType;
  environment: EnvironmentType;
}

const localTimezone = moment.tz(moment.tz.guess()).zoneName();
let possibleTimezones = [localTimezone, "UTC"];


const SchedulerModal: React.FC<ModalProps> = ({
  isSchedulerModal,
  setIsSchedulerModal,
  suite,
  environment,
}: ModalProps) => {
  const { suiteRunSchedule } = useContext(GlobalStateContext) as GlobalStateType;
  const { updateSuiteRunSchedule, createSuiteRunSchedule, deleteSuiteRunSchedule } = useSuiteRuns();

  const cronToInitialValues = useMemo(() =>
    convertCronToVariables(suiteRunSchedule?.schedule || "", suiteRunSchedule?.timezone || null),
    [suiteRunSchedule?.schedule, suiteRunSchedule?.timezone]
  );

  const [selectedOption, setSelectedOption] = useState<string>(
    cronToInitialValues?.newSelectedOption || cronRadioOptions.not_scheduled
  );
  const [selectedDaysOfWeek, setSelectedDaysOfWeek] = useState<string[]>(cronToInitialValues?.newSelectedDaysOfWeek || []);
  const [selectedHour, setSelectedHour] = useState<string>(cronToInitialValues?.newSelectedHour || "1");
  const [selectedMinute, setSelectedMinute] = useState<string>(cronToInitialValues?.newSelectedMinute || "00");
  const [selectedAmPm, setSelectedAmPm] = useState<string>(cronToInitialValues?.newSelectedAmPm || "AM");
  const [selectedTimeZone, setSelectedTimeZone] = useState<string>(cronToInitialValues?.timezone || localTimezone);
  const [selectedDayOfMonth, setSelectedDayOfMonth] = useState<string>(cronToInitialValues?.newSelectedDayOfMonth || "1");
  const [selectedConcurrencyLimit, setSelectedConcurrencyLimit] = useState<number>(suiteRunSchedule?.concurrency_limit || 10);

  const calculateCronFromSchedule = () => {
    // get timezone (if applicable)
    const new_timezone = selectedTimeZone === "UTC" ? "UTC" : moment.tz.guess();
    let newHour = selectedHour;

    // convert hour to 24 hour format
    if (selectedAmPm === "PM" && selectedHour !== "12") {
      newHour = (parseInt(selectedHour) + 12).toString();
    }
    if (selectedAmPm === "AM" && selectedHour === "12") {
      newHour = "0";
    }

    // if every day is selected
    if (selectedOption === cronRadioOptions.daily) {
      return { new_schedule: `cron(${selectedMinute} ${newHour} * * ? *)`, new_timezone };
    }

    // if every week is selected
    if (selectedOption === cronRadioOptions.weekly) {
      return {
        new_schedule: `cron(${selectedMinute} ${newHour} ? * ${selectedDaysOfWeek.map(day => day.toUpperCase()).join(",")} *)`,
        new_timezone,
      };
    }

    // if every month is selected
    if (selectedOption === cronRadioOptions.monthly) {
      return {
        new_schedule: `cron(${selectedMinute} ${newHour} ${selectedDayOfMonth} * ? *)`,
        new_timezone,
      }
    }

    return { new_schedule: null, new_timezone };
  };

  const handleSave = () => {
    // if the schedule existed before is now set to not scheduled then delete
    if (suiteRunSchedule && selectedOption === cronRadioOptions.not_scheduled) {
      deleteSuiteRunSchedule(suiteRunSchedule.id);
      return;
    }

    // if the schedule didn't exist before and still doesn't exist
    if (!suiteRunSchedule && selectedOption === cronRadioOptions.not_scheduled) return;

    // calculate the cron expression from the schedule
    const { new_schedule, new_timezone } = calculateCronFromSchedule();
    if (!new_schedule) return;

    // if the schedule existed before then update
    if (suiteRunSchedule) {
      updateSuiteRunSchedule(suiteRunSchedule.id, new_schedule, new_timezone, selectedConcurrencyLimit);
      return;
    }
    // otherwise create a new schedule
    createSuiteRunSchedule(suite.id, environment.id, new_schedule, new_timezone, selectedConcurrencyLimit);
  };

  useEffect(() => {
    if (suiteRunSchedule?.schedule) {
      // pass
    }

    if (suiteRunSchedule?.timezone) {
      setSelectedTimeZone(moment.tz(suiteRunSchedule.timezone).zoneName());

      if (!possibleTimezones.includes(moment.tz(suiteRunSchedule.timezone).zoneName())) {
        possibleTimezones.push(moment.tz(suiteRunSchedule.timezone).zoneName());
      }
    }

  }, [suiteRunSchedule]);

  return (
    <Dialog.Root open={isSchedulerModal} onOpenChange={setIsSchedulerModal}>
      <Dialog.Content maxWidth={"60vw"} aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b dark:border-[#434447] py-5 px-5 ">
            <p className=" text-black text-base font-semibold dark:text-white">Configure Schedule for {suite.name} on {environment.name}</p>
          </div>
        </Dialog.Title>

        <div className="px-5 pb-4 text-sm">
          <div className=" border border-primary bg-primary/40 px-4 rounded-lg flex items-center py-3.5">
            <p className="text-black text-sm font-normal">
              The Suite Run will be executed by the Puppeteer Worker at the specified interval.
              You can select No Schedule to prevent the Suite Run from running on a regularly scheduled interval.
            </p>
          </div>

          <div className="">
            <div className="py-2">
              <p className="py-2 font-semibold">Suite Run Schedule Type</p>
              <RadioGroup.Root
                defaultValue={selectedOption}
                aria-label="Configure Suite Run to"
                onValueChange={(value) => setSelectedOption(value)}
              >
                <div className="flex flex-col gap-2">
                  {Object.entries(cronRadioOptions).map(([key, value]) => (
                    <div className="flex mt-0.5 items-center" key={key}>
                      <RadioGroup.Item
                        className="bg-white dark:bg-black w-[16px] h-[16px] border dark:border-[#434447] border-[#d9d9d9] rounded-full hover:bg-[#f0f0f0] focus:border-[#388aeb] outline-none cursor-default"
                        value={value}
                        id={value}
                      >
                        <RadioGroup.Indicator className="flex items-center justify-center w-full h-full relative after:w-[8px] after:h-[8px] after:rounded-full after:bg-[#388aeb]" />
                      </RadioGroup.Item>
                      <label htmlFor={value} >
                        <span className="ml-2">{value}</span>
                      </label>
                    </div>
                  ))}
                </div>
              </RadioGroup.Root>
            </div>

            {selectedOption === cronRadioOptions.monthly && (
              <div className="py-2">
                <p className="py-2 font-semibold">Repeat on</p>
                <div className="flex text-md items-center gap-4">
                  <p className="">
                    Day
                  </p>
                  <Select.Root onValueChange={(value: string) => setSelectedDayOfMonth(value)}>
                    <Select.Trigger className="flex items-center justify-between border border-black/20 w-[20%] rounded-lg px-2 py-1 hover:border-black transition-all duration-200">
                      <Select.Value placeholder={selectedDayOfMonth} className="text-sm font-normal" />
                      <Select.Icon>
                        <ChevronDown size={16} className="text-black/50" />
                      </Select.Icon>
                    </Select.Trigger>
                    <Select.Portal>
                      <Select.Content className="bg-white border border-black/20 rounded-lg w-full">
                        <Select.Viewport className="rounded-lg">
                          {[...Array(31)].map((_, index) => (
                            <Select.Item
                              key={index + 1}
                              value={(index + 1).toString()}
                              className="text-sm font-normal p-2 border-b border-[#f0f0f0] bg-white hover:bg-[#f0f0f0] transition-all duration-200"
                            >
                              <Select.ItemText>{(index + 1).toString()}</Select.ItemText>
                            </Select.Item>
                          ))}
                        </Select.Viewport>
                      </Select.Content>
                    </Select.Portal>
                  </Select.Root>
                  <p className="w-full">
                    of each month
                  </p>
                </div>
              </div>
            )}

            {selectedOption === cronRadioOptions.weekly && (
              <div className="py-2">
                <p className="py-2 font-semibold">Repeat on</p>
                <div className="flex gap-2">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                    <button
                      key={day}
                      className={`
                       rounded-full w-[40px] h-[40px] flex items-center justify-center cursor-pointer transition-all duration-200
                      ${selectedDaysOfWeek.includes(day)
                          ? "bg-[#388AEB] text-white"
                          : "border border-black/20 hover:border-black"
                        }
                      `}
                      onClick={() => {
                        if (!selectedDaysOfWeek.includes(day)) setSelectedDaysOfWeek([...selectedDaysOfWeek, day]);
                        else setSelectedDaysOfWeek(selectedDaysOfWeek.filter((d) => d !== day));
                      }}
                    >
                      <p className="text-xs">{day}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {(
              (selectedOption === cronRadioOptions.daily) ||
              (selectedOption === cronRadioOptions.weekly && selectedDaysOfWeek.length > 0) ||
              (selectedOption === cronRadioOptions.monthly)
            ) && (
                <div className="py-2">
                  <p className="py-2 font-semibold">At the time</p>
                  <div className="flex w-1/2 gap-4">
                    <Select.Root onValueChange={(value: string) => setSelectedHour(value)}>
                      <Select.Trigger className="flex items-center justify-between border border-black/20 w-full rounded-lg px-2 py-1 hover:border-black transition-all duration-200">
                        <Select.Value placeholder={selectedHour} className="text-sm font-normal" />
                        <Select.Icon>
                          <ChevronDown size={16} className="text-black/50" />
                        </Select.Icon>
                      </Select.Trigger>
                      <Select.Portal>
                        <Select.Content className="bg-white border border-black/20 rounded-lg w-full">
                          <Select.Viewport className="rounded-lg">
                            {[...Array(12)].map((_, index) => (
                              <Select.Item
                                key={index + 1}
                                value={(index + 1).toString()}
                                className="text-sm font-normal p-2 border-b border-[#f0f0f0] bg-white hover:bg-[#f0f0f0] transition-all duration-200"
                              >
                                <Select.ItemText>{(index + 1).toString()}</Select.ItemText>
                              </Select.Item>
                            ))}
                          </Select.Viewport>
                        </Select.Content>
                      </Select.Portal>
                    </Select.Root>
                    <p className="text-lg text-center flex justify-center items-center font-bold">:</p>
                    <Select.Root onValueChange={(value: string) => setSelectedMinute(value)}>
                      <Select.Trigger className="flex items-center justify-between border border-black/20 w-full rounded-lg px-2 py-1 hover:border-black transition-all duration-200">
                        <Select.Value placeholder={selectedMinute} className="text-sm font-normal" />
                        <Select.Icon>
                          <ChevronDown size={16} className="text-black/50" />
                        </Select.Icon>
                      </Select.Trigger>
                      <Select.Portal>
                        <Select.Content className="bg-white border border-black/20 rounded-lg w-full">
                          <Select.Viewport className="rounded-lg">
                            {["00", "15", "30", "45"].map((item) => (
                              <Select.Item
                                key={item}
                                value={item}
                                className="text-sm font-normal p-2 border-b border-[#f0f0f0] bg-white hover:bg-[#f0f0f0] transition-all duration-200"
                              >
                                <Select.ItemText>{item}</Select.ItemText>
                              </Select.Item>
                            ))}
                          </Select.Viewport>
                        </Select.Content>
                      </Select.Portal>
                    </Select.Root>
                    <Select.Root onValueChange={(value: string) => setSelectedAmPm(value)}>
                      <Select.Trigger className="flex items-center justify-between border border-black/20 w-full rounded-lg px-2 py-1 hover:border-black transition-all duration-200">
                        <Select.Value placeholder={selectedAmPm} className="text-sm font-normal" />
                        <Select.Icon>
                          <ChevronDown size={16} className="text-black/50" />
                        </Select.Icon>
                      </Select.Trigger>
                      <Select.Portal>
                        <Select.Content className="bg-white border border-black/20 rounded-lg w-full">
                          <Select.Viewport className="rounded-lg">
                            {["AM", "PM"].map((item) => (
                              <Select.Item
                                key={item}
                                value={item}
                                className="text-sm font-normal p-2 border-b border-[#f0f0f0] bg-white hover:bg-[#f0f0f0] transition-all duration-200"
                              >
                                <Select.ItemText>{item}</Select.ItemText>
                              </Select.Item>
                            ))}
                          </Select.Viewport>
                        </Select.Content>
                      </Select.Portal>
                    </Select.Root>
                    <p className="text-lg text-center flex justify-center items-center font-bold">,</p>
                    <Select.Root onValueChange={(value: string) => setSelectedTimeZone(value)}>
                      <Select.Trigger className="flex items-center justify-between border border-black/20 w-full rounded-lg px-2 py-1 hover:border-black transition-all duration-200">
                        <Select.Value placeholder={selectedTimeZone} className="text-sm font-normal" />
                        <Select.Icon>
                          <ChevronDown size={16} className="text-black/50" />
                        </Select.Icon>
                      </Select.Trigger>
                      <Select.Portal>
                        <Select.Content className="bg-white border border-black/20 rounded-lg w-full">
                          <Select.Viewport className="rounded-lg">
                            {possibleTimezones.map((item) => (
                              <Select.Item
                                key={item}
                                value={item}
                                className="text-sm font-normal p-2 border-b border-[#f0f0f0] bg-white hover:bg-[#f0f0f0] transition-all duration-200"
                              >
                                <Select.ItemText>{item}</Select.ItemText>
                              </Select.Item>
                            ))}
                          </Select.Viewport>
                        </Select.Content>
                      </Select.Portal>
                    </Select.Root>
                  </div>
                </div>
              )}

            {selectedOption !== cronRadioOptions.not_scheduled && (
              <div className="py-2">
                <p className="py-2 font-semibold">Concurrency Limit</p>
                <input
                  className="w-1/4 outline-none dark:bg-transparent border border-[#d2cdcd] rounded-md py-1 px-2"
                  type="number"
                  placeholder="10"
                  name="concurrency_limit"
                  value={selectedConcurrencyLimit || ""}
                  onChange={(e) => {
                    setSelectedConcurrencyLimit(Number(e.target.value));
                  }}
                  min="1"
                />
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-[#f5f5f5] dark:border-t  dark:border-[#434447]">
          <Flex gap="3" py={"3"} px={"3"} justify="end">
            <Dialog.Close>
              <CustomButton onClick={() => { }} variant="outline" color="gray" className="dark:text-white">
                Cancel
              </CustomButton>
            </Dialog.Close>
            <Dialog.Close>
              <CustomButton onClick={handleSave} color="blue" variant="solid" isPrimary>
                Save
              </CustomButton>
            </Dialog.Close>
          </Flex>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
};

export default SchedulerModal;