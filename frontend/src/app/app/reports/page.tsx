"use client";
import React, { useContext, useEffect, useState } from "react";
import { GlobalStateType } from "../../../utils/typesInterface";
import { GlobalStateContext } from "../../../globalState";
import { Grid, Table } from "@radix-ui/themes";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  FileBarChart2,
  Ban,
  Settings
} from "lucide-react";
import useSuiteRuns from "../../../hooks/useSuiteRuns";
import ConfigureComparisonModal from "../../components/modals/configureComparisonModal";
import * as Tooltip from "@radix-ui/react-tooltip";
import moment from "moment";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import CustomSelect from "../../../elements/select";
import Link from "next/link";
import useBots from "../../../hooks/useBots";
import useSuites from "../../../hooks/useSuites";
import useEnvironment from "../../../hooks/useEnvironment";
import UserHover from "../../components/userHover";
import StatusBar from "../../components/statusBar";
import CustomButton from "../../../elements/button";
import ModalsHandler from "@/app/components/modalsHandler";

const Reports = () => {
  const maxPagesToShow = 5;
  const [currentPage, setCurrentPage] = useState(1);
  const [isComparisonModalOpen, setIsComparisonModalOpen] = useState(false);
  const [isBotsModalOpen, setIsBotsModalOpen] = useState<boolean>(false);
  const [isSuiteModalOpen, setIsSuiteModalOpen] = useState<boolean>(false);
  const [isEnvironmentModalOpen, setIsEnvironmentModalOpen] = useState<boolean>(false);
  const [isTestResultModalOpen, setIsTestResultModalOpen] = useState<boolean>(false);
  const [isEditTestModalOpen, setIsEditTestModalOpen] = useState<boolean>(false);
  const [isEditBaselineModalOpen, setIsEditBaselineModalOpen] = useState<boolean>(false);
  const [isEditVariantModalOpen, setIsEditVariantModalOpen] = useState<boolean>(false);
  const [isSuiteRunResultModal, setIsSuiteRunResultModal] = useState<boolean>(false);
  const [isEditSuiteSettingsModalOpen, setIsEditSuiteSettingsModalOpen] = useState<boolean>(false);

  const {
    selectedBot,
    setSelectedBot,
    selectedSuite,
    setSelectedSuite,
    selectedEnvironment,
    setSelectedEnvironment,
    botLists,
    suiteLists,
    environmentLists,
    setSuiteLists,
    setEnvironmentLists,
    userId,
    organizationId,
  } = useContext(GlobalStateContext) as GlobalStateType;

  const { fetchBots } = useBots(setSelectedBot);
  const { fetchSuites } = useSuites(setSelectedSuite);
  const { fetchEnvironment } = useEnvironment(setSelectedEnvironment);
  const {
    fetchSuiteRuns,
    totalPages,
    suiteRunData,
    isLoading: loading,
  } = useSuiteRuns();

  useEffect(() => {
    if (!userId) return;

    fetchBots();
  }, [userId, organizationId]);

  useEffect(() => {
    if (!selectedBot) {
      setSelectedSuite(null);
      setSelectedEnvironment(null);
      setSuiteLists([]);
      setEnvironmentLists([]);
      return;
    };
    setSuiteLists([]);
    setEnvironmentLists([]);
    setSelectedSuite(null);
    setSelectedEnvironment(null);

    fetchSuites(selectedBot?.id);
    fetchEnvironment(selectedBot.id);
  }, [selectedBot]);

  useEffect(() => {
    if (!selectedBot || !selectedSuite) return;
    fetchSuiteRuns(selectedSuite?.id, null, currentPage, 10);
  }, [selectedBot, selectedSuite, currentPage]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => { });
  };

  const handleNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage(currentPage + 1);
    }
  };

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage(currentPage - 1);
    }
  };

  const getVisiblePages = () => {
    let startPage = Math.max(currentPage - Math.floor(maxPagesToShow / 2), 1);
    let endPage = startPage + maxPagesToShow - 1;

    if (endPage > totalPages) {
      endPage = totalPages;
      startPage = Math.max(endPage - maxPagesToShow + 1, 1);
    }
    return Array.from(
      { length: endPage - startPage + 1 },
      (_, index) => startPage + index
    );
  };

  return (
    <div className="mainContainer flex flex-col">
      <div className=" border-2 border-b-0 rounded-lg rounded-bl-none rounded-br-none border-[#f0f0f0] dark:bg-[#212427] dark:border-[#434447] bg-white mt-8 ">
        <div className="py-5 px-4 border-b border-[#f0f0f0] dark:border-[#434447]">
          <h1 className="font-semibold font-poppin text-3xl dark:text-white text-dark">
            Suite Run Reports
          </h1>
          <p className="text-[#9e9fa0] font-poppin text-base font-normal mt-2">
            After each Suite Run, a full report will be automatically generated that compares the results to a prior Suite Run&apos;s results.
          </p>
        </div>
        <div className="py-4 px-5 ">
          <div className="flex items-end gap-4">
            <div className="w-1/4">
              <CustomSelect
                isAddedBtn={false}
                Label={"Select Bot"}
                options={botLists || []}
                selectedValue={selectedBot}
                placeholder="Select Bot"
                onSelectChange={(selectedOption) => {
                  const fullBot = botLists?.find(b => b.id === selectedOption.id) || null;
                  setSelectedBot(fullBot);
                }}
                disabled={botLists?.length === 0}
              />
            </div>
            <div className="w-1/4">
              <CustomSelect
                isAddedBtn={false}
                Label={"Select Suite"}
                selectedValue={suiteLists?.find(
                  (suite) => suite?.id === selectedSuite?.id
                )}
                placeholder="Select Suite"
                options={suiteLists || []}
                onSelectChange={(selectedOption) => {
                  const fullSuite = suiteLists?.find(s => s.id === selectedOption.id) || null;
                  setSelectedSuite(fullSuite);
                }}
                disabled={!botLists || suiteLists?.length === 0}
              />
            </div>
            <div className="flex ml-auto">
              <CustomButton
                color="blue"
                variant="solid"
                svgIcon={<Settings size={17} />}
                isPrimary
                onClick={() => {
                  setIsComparisonModalOpen(true);
                }}
              >
                Suite Run Report Settings
              </CustomButton>
            </div>
          </div>
        </div>
      </div>

      <div
        className={`
      flex-1
      mb-4
      bg-white dark:bg-[#212427] border-t-0
      border-2 rounded-lg rounded-tl-none rounded-tr-none border-[#f0f0f0] dark:border-[#434447]
         `}
        id="flex-container"
      >
        {!selectedSuite ? (
          <div className=" h-full flex items-center justify-center flex-col">
            <h1 className="font-normal font-poppin text-md text-black dark:text-[#9e9fa0] ">
              Please select options from the dropdowns to view Reports.
            </h1>
          </div>
        ) : (
          <>
            <div className="px-5 py-2 w-full" >
              <Table.Root variant="surface" size={"2"}>
                <Table.Header>
                  <Table.Row>
                    <Table.ColumnHeaderCell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold">
                      Completed On
                    </Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold">
                      Suite Run Name
                    </Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold">
                      Suite Run ID
                    </Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold">
                      Environment
                    </Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold">
                      Initiated By
                    </Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b] dark:bg-[#2a2d30] text-sm font-semibold">
                      Status
                    </Table.ColumnHeaderCell>
                    <Table.ColumnHeaderCell className="dark:bg-[#2a2d30] text-sm font-semibold">
                      Interactive Report
                    </Table.ColumnHeaderCell>
                  </Table.Row>
                </Table.Header>
                {loading ? (
                  <Table.Body>
                    {Array(5)
                      .fill(5)
                      .map((_, i) => (
                        <Table.Row key={i} className="align-middle">
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-[#373a3b]">
                            <Skeleton count={1} width={100} height={25} />
                          </Table.Cell>
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-[#373a3b]">
                            <Skeleton count={1} width={100} height={25} />
                          </Table.Cell>
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-[#373a3b]">
                            <Skeleton count={1} width={100} height={25} />
                          </Table.Cell>
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-[#373a3b]">
                            <Skeleton count={1} width={100} height={25} />
                          </Table.Cell>
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-[#373a3b]">
                            <Skeleton count={1} width={100} height={25} />
                          </Table.Cell>
                          <Table.Cell className="dark:border-[#373a3b]">
                            <Skeleton count={1} width={100} height={25} />
                          </Table.Cell>
                        </Table.Row>
                      ))}
                  </Table.Body>
                ) : (
                  <Table.Body>
                    {suiteRunData.map((data, i) => (
                      !["Stopped", "Running", "Skipped", "Evaluating"].includes(data.status || "") && (
                        <Table.Row key={i} className="h-[47px] align-middle">
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-r dark:border-[#373a3b]">
                            <p className="overflow-hidden text-ellipsis whitespace-nowrap">
                              {typeof data?.completed_at === "string"
                                ? moment.utc(data.completed_at).local().format(
                                  "M/D/YY h:mm A"
                                )
                                : ""}
                            </p>
                          </Table.Cell>
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-[#373a3b]">
                            <div className="w-[100px] xl:w-[200px] 2xl:w-full flex items-center">
                              <p className="overflow-hidden text-ellipsis whitespace-nowrap ">
                                {data?.name || `${selectedSuite?.name} - ${environmentLists?.find((item) => item?.id === data?.environment_id)?.name}`}
                              </p>
                            </div>
                          </Table.Cell>
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-[#373a3b]">
                            <div className="w-[60px] xl:w-[120px] 2xl:w-full flex items-center">
                              <p className="overflow-hidden text-ellipsis whitespace-nowrap ">
                                {data?.id}
                              </p>
                              <Tooltip.Provider skipDelayDuration={100}>
                                <Tooltip.Root delayDuration={100}>
                                  <Tooltip.Trigger asChild>
                                    <button
                                      onClick={() => copyToClipboard(data?.id)}
                                      className="outline-none border-none bg-transparent hover:text-[#388aeb] disabled:hover:text-[#adb1bd] disabled:cursor-not-allowed"
                                    >
                                      <Copy size={16} className="ms-2" />
                                    </button>
                                  </Tooltip.Trigger>
                                  <Tooltip.Portal>
                                    <Tooltip.Content className="TooltipContent dark:bg-white dark:text-black">
                                      Copy suite id
                                      <Tooltip.Arrow className="TooltipArrow dark:fill-[#e4e5e5]" />
                                    </Tooltip.Content>
                                  </Tooltip.Portal>
                                </Tooltip.Root>
                              </Tooltip.Provider>
                            </div>
                          </Table.Cell>
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-[#373a3b]">
                            <div className="">
                              <p className="overflow-hidden text-ellipsis whitespace-nowrap ">
                                {
                                  environmentLists?.find(
                                    (item) => item?.id === data?.environment_id
                                  )?.name
                                }
                              </p>
                            </div>
                          </Table.Cell>
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-[#373a3b]">
                            {data.initiation_type == "Manual" ? (
                              <div className=" flex gap-2 items-center">
                                <UserHover user_id={data.created_by} border={false} />
                              </div>
                            ) : (
                              <div className=" flex gap-2 items-center">
                                {data.initiation_type}
                              </div>
                            )}
                          </Table.Cell>
                          <Table.Cell className="border-r border-[#d2cdcd] dark:border-[#373a3b]">
                            <div className="w-min">
                              <StatusBar
                                status={data?.status || ""}
                                statusInfo={data?.status_info || ""}
                                passRate={data?.pass_rate || 0}
                                completedCount={data?.completed_evaluations || 0}
                                totalCount={data?.total_evaluations || 0}
                                shortened={true}
                              />
                            </div>
                          </Table.Cell>
                          <Table.Cell className="">
                            {suiteRunData.length > 1 ? (
                              <Link
                                className="text-[#388AEB] font-normal text-xs flex items-center gap-3 w-full"
                                href={
                                  "/interactive-report?suite_run_id=" + data?.id
                                }
                                target="_blank"
                              >
                                <FileBarChart2 size={14} />
                                Link to Report
                              </Link>
                            ) : (
                              <div
                                className="font-normal opacity-50 text-xs flex items-center gap-3 w-full"
                              >
                                <Ban size={14} />
                                Need {">"}1 Suite Runs
                              </div>
                            )}
                          </Table.Cell>
                        </Table.Row>
                      )))}
                  </Table.Body>
                )}
              </Table.Root>
            </div>
            <div className="w-full flex justify-end items-center">
              {suiteRunData?.length !== 0 && (
                <nav className="flex items-center justify-end px-3 h-[64px] w-[292px]">
                  <div className=" ">
                    <button
                      onClick={handlePreviousPage}
                      disabled={currentPage === 1}
                      className="flex items-center border-transparent pr-1 disabled:text-[#bfbfbf] text-sm font-medium text-gray-500 hover:border-gray-300 hover:text-gray-700"
                    >
                      <ChevronLeft
                        className="h-5 w-5 text-gray-400"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                  <div className="hidden md:flex gap-2 mx-1.5">
                    {getVisiblePages().map((page) => (
                      <button
                        key={page}
                        onClick={() => setCurrentPage(page)}
                        className={`flex justify-center items-center border-2 px-4 w-[32px] h-[34px] rounded-md text-sm font-normal font-poppin ${currentPage === page
                          ? "text-[#388AEB] font-semibold border-1 border-[#388AEB]"
                          : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700"
                          }`}
                      >
                        {page}
                      </button>
                    ))}
                  </div>
                  <div className="">
                    <button
                      onClick={handleNextPage}
                      disabled={currentPage === totalPages}
                      className="flex items-center  border-transparent pl-1 disabled:text-[#bfbfbf] text-sm font-medium text-gray-500 hover:border-gray-300 hover:text-gray-700"
                    >
                      <ChevronRight
                        className="h-5 w-5 text-gray-400"
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </nav>
              )}
            </div>
          </>
        )}
      </div>

      {isComparisonModalOpen && (
        <ConfigureComparisonModal
          title="Configure Suite Run Reports"
          isComparisonModalOpen={isComparisonModalOpen}
          setIsComparisonModalOpen={setIsComparisonModalOpen}
          setSelectedEnvironment={setSelectedEnvironment}
          selectedEnvironment={selectedEnvironment}
          selectedSuite={selectedSuite}
          setSelectedSuite={setSelectedSuite}
        />
      )}

      <ModalsHandler
        isBotsModalOpen={isBotsModalOpen}
        setIsBotsModalOpen={setIsBotsModalOpen}
        isSuiteModalOpen={isSuiteModalOpen}
        setIsSuiteModalOpen={setIsSuiteModalOpen}
        isEnvironmentModalOpen={isEnvironmentModalOpen}
        setIsEnvironmentModalOpen={setIsEnvironmentModalOpen}
        isTestResultModalOpen={isTestResultModalOpen}
        setIsTestResultModalOpen={setIsTestResultModalOpen}
        isEditTestModalOpen={isEditTestModalOpen}
        setIsEditTestModalOpen={setIsEditTestModalOpen}
        isEditBaselineModalOpen={isEditBaselineModalOpen}
        setIsEditBaselineModalOpen={setIsEditBaselineModalOpen}
        isEditVariantModalOpen={isEditVariantModalOpen}
        setIsEditVariantModalOpen={setIsEditVariantModalOpen}
        isSuiteRunResultModalOpen={isSuiteRunResultModal}
        setIsSuiteRunResultModalOpen={setIsSuiteRunResultModal}
        isEditSuiteSettingsModalOpen={isEditSuiteSettingsModalOpen}
        setIsEditSuiteSettingsModalOpen={setIsEditSuiteSettingsModalOpen}
      />

    </div>
  );
};

export default Reports;
