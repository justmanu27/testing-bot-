import CustomSelect from "../../../elements/select";
import { BotType, SuiteType, EnvironmentType, Option } from "../../../utils/typesInterface";

interface SelectBotSuiteEnvProps {
  botLists: BotType[];
  selectedBot: BotType | null;
  setSelectedBot: (bot: BotType | null) => void;
  suiteLists: SuiteType[];
  selectedSuite: SuiteType | null;
  setSelectedSuite: (suite: SuiteType | null) => void;
  environmentLists: EnvironmentType[];
  selectedEnvironment: EnvironmentType | null;
  setSelectedEnvironment: (environment: EnvironmentType | null) => void;
  setIsBotsModalOpen: (open: boolean) => void;
  setIsSuiteModalOpen: (open: boolean) => void;
  setIsEnvironmentModalOpen: (open: boolean) => void;
}

// Helper to convert full type to Option for CustomSelect
const toOption = <T extends { id: string; name: string }>(item: T | null): Option | null =>
  item ? { id: item.id, name: item.name } : null;

const SelectBotSuiteEnv = ({
  botLists,
  selectedBot,
  setSelectedBot,
  suiteLists,
  selectedSuite,
  setSelectedSuite,
  environmentLists,
  selectedEnvironment,
  setSelectedEnvironment,
  setIsBotsModalOpen,
  setIsSuiteModalOpen,
  setIsEnvironmentModalOpen
}: SelectBotSuiteEnvProps) => {
  return (
    <div className="gap-7 py-4 px-4 flex justify-between items-center">
      <div className="w-full">
        <CustomSelect
          onClick={() => setIsBotsModalOpen(true)}
          Btntext="Add / Modify Bots"
          Label={"Select Bot"}
          options={botLists || []}
          selectedValue={toOption(selectedBot)}
          placeholder="Select Bot"
          onSelectChange={(selectedOption) => {
            const fullBot = botLists.find(b => b.id === selectedOption.id) || null;
            setSelectedBot(fullBot);
          }}
        />
      </div>
      <div className="w-full">
        <CustomSelect
          onClick={() => setIsSuiteModalOpen(true)}
          Label={"Select Suite"}
          Btntext="Add / Modify Suites"
          selectedValue={toOption(selectedSuite)}
          placeholder="Select Suite"
          options={suiteLists || []}
          onSelectChange={(selectedOption) => {
            const fullSuite = suiteLists.find(s => s.id === selectedOption.id) || null;
            setSelectedSuite(fullSuite);
          }}
          disabled={botLists?.length === 0}
        />
      </div>
      <div className="w-full">
        <CustomSelect
          onClick={() => setIsEnvironmentModalOpen(true)}
          Label={"Select Environment"}
          placeholder="Select Environment"
          Btntext="Add / Modify Environments"
          selectedValue={toOption(selectedEnvironment)}
          options={environmentLists || []}
          onSelectChange={(selectedOption) => {
            const fullEnv = environmentLists.find(e => e.id === selectedOption.id) || null;
            setSelectedEnvironment(fullEnv);
          }}
          disabled={botLists?.length === 0}
        />
      </div>
    </div>
  )
};

export default SelectBotSuiteEnv;
