import { useContext, useEffect } from "react";

import { Select, Tooltip } from "antd";

import { selectContext } from "../../../context/selectValuesContext";
import { useGetAllBotsQuery } from "../../../lib/Bots";
import { useGetEnvironmentsOfBotQuery } from "../../../lib/Environments";
import { useGetSuitesOfBotQuery } from "../../../lib/Suites";

/**
 * Component that allows users to select the Bot, Suite or Environment they want to use (only displayed when
 * there is more than one Bot, Suite or Environment).
 */
export default function SelectContainer({ show = false }: { show?: boolean }) {
  const { selectValues, setSelectValues } = useContext(selectContext);

  const { data: botsRes } = useGetAllBotsQuery();
  const { data: botsData } = botsRes || {};

  const { data: suitesRes } = useGetSuitesOfBotQuery(selectValues.botsId);
  const { data: suitesData } = suitesRes || {};

  const { data: environmentsRes } = useGetEnvironmentsOfBotQuery(
    selectValues.botsId
  );
  const { data: environmentsData } = environmentsRes || {};

  const botsOptions = botsData?.map((bot) => ({
    value: bot.id,
    label: bot.name,
  }));

  const environmentsOptions = environmentsData?.map((environment) => ({
    value: environment.id,
    label: environment.name,
  }));

  const suitesOptions = suitesData?.map((suite) => ({
    value: suite.id,
    label: suite.name,
  }));

  useEffect(() => {
    // if not set, set to get local storage or default to first in list
    if (!selectValues.botsId && botsData?.length && botsData.length > 0 && botsData[0]) {
      const cachedBot = localStorage.getItem("bot");
      setSelectValues((prev) => ({
        ...prev,
        botsId: cachedBot ? JSON.parse(cachedBot).id : botsData[0].id,
      }));
    }
    if (!selectValues.suitesId && suitesData?.length && suitesData.length > 0 && suitesData[0]) {
      const cachedSuite = localStorage.getItem("suite");
      setSelectValues((prev) => ({
        ...prev,
        suitesId: cachedSuite ? JSON.parse(cachedSuite).id : suitesData[0].id,
      }));
    }
    if (!selectValues.environmentsId && environmentsData?.length && environmentsData.length > 0 && environmentsData[0]) {
      const cachedEnvironment = localStorage.getItem("environment");
      setSelectValues((prev) => ({
        ...prev,
        environmentsId: cachedEnvironment ? JSON.parse(cachedEnvironment).id : environmentsData[0].id,
      }));
    }

    // if selectValues are set, make sure the local storage is updated to match the selectValues
    if (selectValues.botsId) {
      localStorage.setItem("bot", JSON.stringify(botsData?.find((bot) => bot.id === selectValues.botsId)));
    }
    if (selectValues.environmentsId) {
      localStorage.setItem("environment", JSON.stringify(environmentsData?.find((environment) => environment.id === selectValues.environmentsId)));
    }
    if (selectValues.suitesId) {
      localStorage.setItem("suite", JSON.stringify(suitesData?.find((suite) => suite.id === selectValues.suitesId)));
      console.log("selectValues changed, updating local storage to match");
    }
  }, [selectValues, botsData, environmentsData, suitesData]);


  if (!show) return null;
  return (
    <>
      <Select
        className="grow truncate"
        placeholder="Select Bot"
        key="bots"
        onChange={(value) => {
          setSelectValues(() => ({
            environmentsId: null,
            suitesId: null,
            botsId: value,
          }));
          localStorage.setItem(
            "bot",
            JSON.stringify(botsData?.find((bot) => bot.id === value))
          );
          localStorage.removeItem("suite");
          localStorage.removeItem("environment");
        }}
        disabled={!botsOptions?.length}
        options={botsOptions}
        listHeight={150}
        value={(botsOptions?.length || 0) > 0 ? selectValues.botsId : null}
        popupMatchSelectWidth={false}
      />
      <Tooltip
        color="var(--text-color)"
        styles={{
          root: {
            fontSize: "14px",
          },
        }}
        title={
          selectValues.botsId
            ? ""
            : "To filter by Suite, select a Bot filter first"
        }
        classNames={{ root: "flex-1" }}
      >
        <Select
          className="grow truncate"
          placeholder="Select Suite"
          key="suites"
          onChange={(value) => {
            setSelectValues((prev) => ({ ...prev, suitesId: value }));
            localStorage.setItem(
              "suite",
              JSON.stringify(suitesData?.find((swt) => swt.id === value))
            );
          }}
          disabled={!suitesOptions?.length}
          options={suitesOptions}
          listHeight={150}
          value={
            (suitesOptions?.length || 0) > 0 ? selectValues.suitesId : null
          }
          popupMatchSelectWidth={false}
        />
      </Tooltip>
      <Tooltip
        color="var(--text-color)"
        title={selectValues.botsId ? "" : "Select a Bot filter first"}
        classNames={{ root: "flex-1" }}
      >
        <Select
          className="grow truncate"
          placeholder="Select Environment"
          key="environments"
          onChange={(value) => {
            setSelectValues((prev) => ({ ...prev, environmentsId: value }));
            localStorage.setItem(
              "environment",
              JSON.stringify(environmentsData?.find((env) => env.id === value))
            );
          }}
          disabled={!environmentsOptions?.length}
          options={environmentsOptions}
          listHeight={150}
          value={
            (environmentsOptions?.length || 0) > 0
              ? selectValues.environmentsId
              : null
          }
          popupMatchSelectWidth={false}
        />
      </Tooltip>
    </>
  );
}
