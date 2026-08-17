"use client";

import React, { useState, useMemo, useEffect } from "react";
import {
  BaselineType,
  BotType,
  EnvironmentType,
  GlobalStateType,
  SuiteType,
  TestType,
  ScheduleType,
  OrganizationMembership,
} from "./utils/typesInterface";
import { GlobalStateContext } from "./globalState";
import { syncExtensionLocalStorage } from "./utils/extension";

/**
 * Global state provider - simplified for single-tenant mode.
 * No authentication required - all users have full access.
 */
export const GlobalStateProvider = ({
  children,
}: {
  children: React.ReactNode;
}) => {
  const [selectedBot, setSelectedBot] = useState<BotType | null>(null);
  const [selectedSuite, setSelectedSuite] = useState<SuiteType | null>(null);
  const [selectedEnvironment, setSelectedEnvironment] = useState<EnvironmentType | null>(null);
  const [botLists, setBotLists] = useState<BotType[]>([]);
  const [suiteLists, setSuiteLists] = useState<SuiteType[]>([]);
  const [baselines, setBaselines] = useState<BaselineType[]>([]);
  const [testData, setTestData] = useState<TestType[] | null>(null);
  const [isApiLoading, setIsApiLoading] = useState<boolean>(false);
  const [environmentLists, setEnvironmentLists] = useState<EnvironmentType[]>([]);
  const [suiteRunSchedule, setSuiteRunSchedule] = useState<ScheduleType | null>(null);
  const [loaderMessage, setLoaderMessage] = useState<string | null>(null);
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [selectedTestName, setSelectedTestName] = useState<string | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [selectedBaselineId, setSelectedBaselineId] = useState<string | null>(null);
  const [selectedSuiteRunId, setSelectedSuiteRunId] = useState<string | null>(null);
  const [selectedTestRunId, setSelectedTestRunId] = useState<string | null>(null);
  const [selectedVariantRunId, setSelectedVariantRunId] = useState<string | null>(null);
  const [selectedEvaluationId, setSelectedEvaluationId] = useState<string | null>(null);
  const [defaultGeneratingMessage, setDefaultGeneratingMessage] = useState<string>("Generating Framework...");
  const [defaultGeneratingDescription, setDefaultGeneratingDescription] = useState<string>("You can leave this page and check back later, or wait for it to finish.");

  // Single-tenant mode: hardcode user/org to "system"
  const organizationId = "system";
  const userId = "system";

  const clearData = () => {
    setSelectedBot(null);
    setSelectedSuite(null);
    setSelectedEnvironment(null);
    setBotLists([]);
    setSuiteLists([]);
    setEnvironmentLists([]);
    setBaselines([]);
    setTestData(null);
    setLoaderMessage(null);
    setSuiteRunSchedule(null);
  };

  useEffect(() => {
    if (selectedBot?.id) {
      localStorage.setItem("selectedBotId", selectedBot.id);
      syncExtensionLocalStorage();
    }
  }, [selectedBot]);

  useEffect(() => {
    if (selectedSuite?.id) {
      localStorage.setItem("selectedSuiteId", selectedSuite.id);
      syncExtensionLocalStorage();
    }
  }, [selectedSuite]);

  useEffect(() => {
    if (selectedEnvironment?.id) {
      localStorage.setItem("selectedEnvironmentId", selectedEnvironment.id);
      syncExtensionLocalStorage();
    }
  }, [selectedEnvironment]);

  // Single-tenant mode: no organization memberships needed
  const organizationMemberships = useMemo<OrganizationMembership[] | undefined>(() => {
    return undefined;
  }, []);

  const updateBotRow = (updatedBot: BotType) => {
    setBotLists((prevbotlist) => {
      return prevbotlist?.map((bot) =>
        bot?.id === updatedBot?.id ? updatedBot : bot
      );
    });
  };
  const addBotRow = (addedBot: BotType) => {
    setBotLists((prevBot) => [...prevBot, addedBot]);
    setSelectedBot(addedBot);
  };

  const copyBot = (addedBot: BotType) => {
    setBotLists((prevBot) => [...prevBot, addedBot]);
    setSelectedBot(addedBot);
  };

  const deleteBotRow = (deletedBot: string) => {
    setBotLists((prevBot) => prevBot?.filter((bot) => bot.id !== deletedBot));
    if (selectedBot?.id === deletedBot) {
      const newBot = botLists.find(bot => bot.id !== deletedBot);
      setSelectedBot(newBot || null);
    }
  };

  const updateSuiteRow = (updatedSuite: Partial<SuiteType> & { id: string }) => {
    setSuiteLists((prevSuiteLists) => {
      return prevSuiteLists.map((suite) =>
        suite.id === updatedSuite.id ? { ...suite, ...updatedSuite } : suite
      );
    });

    if (selectedSuite?.id === updatedSuite.id) {
      setSelectedSuite((prev) => prev ? { ...prev, ...updatedSuite } : null);
    }
  };

  const addSuiteRow = (addedSuite: SuiteType) => {
    setSuiteLists((prevSuite) => [...prevSuite, addedSuite]);
    setSelectedSuite(addedSuite);
  };
  const deleteSuiteRow = (deletedSuite: string) => {
    setSuiteLists((prevSuite) =>
      prevSuite.filter((suite) => suite.id !== deletedSuite)
    );
    if (selectedSuite?.id === deletedSuite) {
      const newSuite = suiteLists.find(suite => suite.id !== deletedSuite);
      setSelectedSuite(newSuite || null);
    }
  };

  const copySuite = (addedSuite: SuiteType) => {
    setSuiteLists((prevSuite) => [...prevSuite, addedSuite]);
    setSelectedSuite(addedSuite);
  };

  const updateEnvironmentRow = (updatedEnvironment: Partial<EnvironmentType> & { id: string }, _environmentLists?: EnvironmentType[]) => {
    setEnvironmentLists((prevEnvironment) => {
      return prevEnvironment?.map((environment) =>
        environment?.id === updatedEnvironment?.id
          ? { ...environment, ...updatedEnvironment }
          : environment
      );
    });
  };
  const addEnvironmentRow = (addedEnvironment: EnvironmentType) => {
    setEnvironmentLists((prevEnvironment) => [
      ...prevEnvironment,
      addedEnvironment,
    ]);
  };
  const deleteEnvironmentRow = (deletedEnvironment: string) => {
    setEnvironmentLists((prevEnvironment) =>
      prevEnvironment.filter(
        (environment) => environment.id !== deletedEnvironment
      )
    );
    if (selectedEnvironment?.id === deletedEnvironment) {
      const newEnvironment = environmentLists.find(environment => environment.id !== deletedEnvironment);
      setSelectedEnvironment(newEnvironment || null);
    }
  };

  const deleteBaselineData = (deletebaseline: string) => {
    setBaselines((prevBaseline) =>
      prevBaseline.filter((baseline) => baseline.id !== deletebaseline)
    );
  };

  const addNewBaseline = (addedBaseline: BaselineType, baselinesArg?: BaselineType[]) => {
    const baseList = baselinesArg ?? baselines;
    setBaselines([...baseList, addedBaseline]);
  };

  const deleteTestRuns = (deleteTest: string, testDataArg?: TestType[] | null) => {
    const data = testDataArg ?? testData ?? [];
    setTestData(data.filter((test) => test.id !== deleteTest));
  };

  const updateTestdata = (updateTest: Partial<TestType> & { id: string }, testDataArg?: TestType[] | null) => {
    const data = testDataArg ?? testData ?? [];
    setTestData(
      data.map((test) =>
        test.id === updateTest.id
          ? {
            ...test,
            ...updateTest,
          }
          : test
      )
    );
    if (updateTest.suite_id && updateTest.suite_id !== selectedSuite?.id) {
      setTestData(data.filter((test) => test.id !== updateTest.id));
    }
  };

  const contextValue: GlobalStateType = {
    selectedBot,
    selectedSuite,
    selectedEnvironment,
    setSelectedBot,
    setSelectedSuite,
    setSelectedEnvironment,
    botLists: botLists?.sort((a: BotType, b: BotType) => {
      let nameA = a.name.toUpperCase();
      let nameB = b.name.toUpperCase();
      if (nameA < nameB) return -1;
      if (nameA > nameB) return 1;
      return 0;
    }),
    setBotLists,
    updateBotRow,
    addBotRow,
    deleteBotRow,
    suiteLists: suiteLists?.sort((a: SuiteType, b: SuiteType) => {
      let nameA = a.name.toUpperCase();
      let nameB = b.name.toUpperCase();
      if (nameA < nameB) return -1;
      if (nameA > nameB) return 1;
      return 0;
    }),
    setSuiteLists,
    updateSuiteRow,
    deleteSuiteRow,
    addSuiteRow,
    environmentLists: environmentLists?.sort((a: EnvironmentType, b: EnvironmentType) => {
      let nameA = a.name.toUpperCase();
      let nameB = b.name.toUpperCase();
      if (nameA < nameB) return -1;
      if (nameA > nameB) return 1;
      return 0;
    }),
    setEnvironmentLists,
    updateEnvironmentRow,
    addEnvironmentRow,
    deleteEnvironmentRow,
    copyBot,
    copySuite,
    baselines,
    setBaselines,
    deleteBaselineData,
    addNewBaseline,
    testData,
    setTestData,
    deleteTestRuns,
    updateTestdata,
    isApiLoading,
    setIsApiLoading,
    organizationMemberships,
    organizationId,
    userId,
    loaderMessage,
    setLoaderMessage,
    suiteRunSchedule,
    setSuiteRunSchedule,
    selectedTestId,
    setSelectedTestId,
    selectedTestName,
    setSelectedTestName,
    selectedVariantId,
    setSelectedVariantId,
    selectedBaselineId,
    setSelectedBaselineId,
    selectedSuiteRunId,
    setSelectedSuiteRunId,
    selectedTestRunId,
    setSelectedTestRunId,
    selectedVariantRunId,
    setSelectedVariantRunId,
    selectedEvaluationId,
    setSelectedEvaluationId,
    defaultGeneratingMessage,
    setDefaultGeneratingMessage,
    defaultGeneratingDescription,
    setDefaultGeneratingDescription,
  };

  return (
    <GlobalStateContext.Provider value={contextValue}>
      {children}
    </GlobalStateContext.Provider>
  );
};
