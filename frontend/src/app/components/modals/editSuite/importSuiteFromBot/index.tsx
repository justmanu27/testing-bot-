import { Dialog, Flex } from "@radix-ui/themes";
import React, { useContext, useEffect, useState } from "react";
import CustomButton from "../../../../../elements/button";
import useSuites from "../../../../../hooks/useSuites";
import { GlobalStateContext } from "../../../../../globalState";
import { GlobalStateType, ListAllSuites, AllSuites } from "../../../../../utils/typesInterface";
import * as Accordion from "@radix-ui/react-accordion";
import { Check, ChevronDown } from "lucide-react";
import Skeleton from "react-loading-skeleton";
import * as Checkbox from "@radix-ui/react-checkbox";
import InfoMark from "@/app/components/infoMark";

interface ModalProps {
  isImportSuiteFromBotModal: boolean;
  setIsImportSuiteFromBotModal: (value: boolean) => void;
  onSubmit: (selectedSuiteIds: string[], includeBaselines: boolean) => void;
}

const ImportSuiteFromBotModal: React.FC<ModalProps> = ({
  isImportSuiteFromBotModal,
  setIsImportSuiteFromBotModal,
  onSubmit,
}: ModalProps) => {
  const { setSelectedSuite, selectedBot } = useContext(GlobalStateContext) as GlobalStateType;
  const { fetchAllSuites, isSuitesLoading } = useSuites(setSelectedSuite);

  const [allSuites, setAllSuites] = useState<AllSuites[]>([]);
  const [selectedSuiteIds, setSelectedSuiteIds] = useState<string[]>([]);
  const [includeBaselines, setIncludeBaselines] = useState<boolean>(false);

  useEffect(() => {
    fetchAllSuites().then((res: ListAllSuites) => {
      setAllSuites(res.data);
    });
  }, []);

  return (
    <Dialog.Root open={isImportSuiteFromBotModal} onOpenChange={setIsImportSuiteFromBotModal}>
      <Dialog.Content maxWidth={"700px"} aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] h-[56px] flex items-center px-5 ">
            <p className=" text-black text-base font-semibold dark:text-white">
              Import Suite{selectedSuiteIds.length > 1 ? "s" : ""} from an existing Bot
            </p>
          </div>
        </Dialog.Title>

        <div className="px-4 pt-2 pb-4 overflow-y-auto max-h-[60vh]">
          <div className="border border-primary bg-primary/40 px-4 rounded-lg flex items-center py-3.5">
            <p className="text-black text-sm font-normal dark:text-white">
              Select which Suites you would like to import into the current Bot. A new Suite will be created for each selected Suite
              with the same configuration as the original Suite (including Tests, Variants, Success Criteria, Languages, etc) but
              all recordings will be modified to match the format of the current Bot&apos;s webpage structure.
            </p>
          </div>

          {isSuitesLoading ? (
            <div className="w-full my-2">
              <Skeleton height={150} />
            </div>
          ) : (
            <Accordion.Root
              className="my-6 border-t border-b border-[#d0d0d0] rounded-lg"
              type="multiple"
              defaultValue={[]}
            >
              {allSuites.map((bot, index) => (bot.bot_id !== selectedBot?.id && (
                <Accordion.Item
                  key={index}
                  value={bot.bot_id}
                  className={`w-full ${index === 0 ? "" : "border-t border-[#d0d0d0]"}`}
                >
                  <Accordion.Trigger className="w-full group py-3 px-4">
                    <div className="flex flex-row justify-between w-full items-center">
                      <div className="flex items-center">
                        <ChevronDown
                          size={16}
                          className="mr-2 opacity-50 group-hover:opacity-100 transition-all duration-300 group-data-[state=open]:rotate-180"
                        />
                        <span className="font-normal text-sm">{bot.bot_name}</span>
                      </div>
                    </div>
                  </Accordion.Trigger>
                  <Accordion.Content
                    className="AccordionContent border-t border-[#d0d0d0] px-4 bg-[#FDFCFA] dark:bg-[#212427]"
                  >
                    <div className="py-4">
                      <div className="flex flex-col gap-2 ml-4">
                        {bot.suites.map((suite, index) => (
                          <div key={index} className="flex items-center gap-2">
                            <Checkbox.Root
                              id={suite.id}
                              checked={selectedSuiteIds.includes(suite.id)}
                              onCheckedChange={(checked) => {
                                if (checked) {
                                  setSelectedSuiteIds([...selectedSuiteIds, suite.id]);
                                } else {
                                  setSelectedSuiteIds(selectedSuiteIds.filter(id => id !== suite.id));
                                }
                              }}
                              className="border border-[#d9d9d9] hover:bg-violet3 flex h-[17px] w-[17px] appearance-none items-center justify-center rounded-[4px] bg-white outline-none cursor-pointer"
                            >
                              <Checkbox.Indicator className="text-white bg-[#388aeb] w-full h-full flex items-center justify-center">
                                <Check size={13} />
                              </Checkbox.Indicator>
                            </Checkbox.Root>
                            <label htmlFor={suite.id} className="text-sm">{suite.name}</label>
                          </div>
                        ))}
                      </div>
                    </div>
                  </Accordion.Content>
                </Accordion.Item>
              )))}
            </Accordion.Root>
          )}

          <div className="flex items-center gap-2 mt-8 mb-4">
            <Checkbox.Root
              onCheckedChange={() => {
                setIncludeBaselines(!includeBaselines);
              }}
              checked={includeBaselines}
              className="border border-[#d9d9d9] hover:bg-violet3 flex h-[17px] w-[17px] appearance-none items-center justify-center rounded-[4px] bg-white outline-none cursor-pointer "
            >
              <Checkbox.Indicator className="text-white bg-[#388aeb] w-full h-full flex items-center justify-center ">
                <Check size={13} />
              </Checkbox.Indicator>
            </Checkbox.Root>
            <h1 className="text-sm font-normal">
              {`Include Baselines when importing Suite${selectedSuiteIds.length > 1 ? "s" : ""}.`}
            </h1>
            <InfoMark info="Leaving this unchecked will create all Tests without Baselines, which will be set on each Test's first Run." />
          </div>

        </div>


        <div className="border-t border-[#f5f5f5] dark:border-t dark:border-[#434447]">
          <Flex gap="3" py={"3"} px={"3"} justify="end">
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
                onClick={() => onSubmit(selectedSuiteIds, includeBaselines)}
                variant="solid"
                color="blue"
                isPrimary
                disabled={selectedSuiteIds.length === 0}
              >
                {selectedSuiteIds.length >= 1 ? (
                  <>
                    Import {selectedSuiteIds.length} Suite{selectedSuiteIds.length > 1 ? "s" : ""}
                  </>
                ) : (
                  <>
                    No Suites Selected
                  </>
                )}
              </CustomButton>
            </Dialog.Close>
          </Flex>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
};

export default ImportSuiteFromBotModal;
