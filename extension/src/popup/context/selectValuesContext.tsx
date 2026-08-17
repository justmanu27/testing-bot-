import { createContext } from "react";

import type { SelectValues } from "@hooks/useSelectValues";
import useSelectValues from "@hooks/useSelectValues";

export const selectContext = createContext<{
  selectValues: SelectValues;
  setSelectValues: React.Dispatch<React.SetStateAction<SelectValues>>;
}>({
  selectValues: { botsId: null, environmentsId: null, suitesId: null },
  setSelectValues: () => { },
});

/**
 * Provides the Bots, Suites of Environments of an user for a given organization.
 */
export default function SelectValuesProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { setSelectValues, selectValues } = useSelectValues();

  return (
    <selectContext.Provider
      value={{
        selectValues,
        setSelectValues,
      }}
    >
      {children}
    </selectContext.Provider>
  );
}
