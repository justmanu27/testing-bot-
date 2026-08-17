import { useState, useEffect } from "react";

export interface SelectValues {
  botsId: string | null;
  environmentsId: string | null;
  suitesId: string | null;
}

/**
 * Provides the Bots, Suites of Environments of an user for a given organization.
 */
export default function useSelectValues() {
  const [selectValues, setSelectValues] = useState<SelectValues>(() => {
    const initialValues: SelectValues = {
      botsId: null,
      environmentsId: null,
      suitesId: null
    };

    chrome.storage.local.get(['selectedBotId', 'selectedEnvironmentId', 'selectedSuiteId'], (result) => {
      initialValues.botsId = result.selectedBotId || null;
      initialValues.environmentsId = result.selectedEnvironmentId || null;
      initialValues.suitesId = result.selectedSuiteId || null;
    });

    return initialValues;
  });

  useEffect(() => {
    // update the chrome storage with new values
    chrome.storage.local.set({ selectedBotId: selectValues.botsId, selectedSuiteId: selectValues.suitesId, selectedEnvironmentId: selectValues.environmentsId });
  }, [selectValues]);

  return { selectValues, setSelectValues };
}
