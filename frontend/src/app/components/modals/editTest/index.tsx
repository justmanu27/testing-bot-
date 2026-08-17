/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable react-hooks/rules-of-hooks */

import { Dialog } from "@radix-ui/themes";
import React, { ChangeEvent, useContext, useEffect, useState, useRef } from "react";
import { Check, Trash, Pencil, Settings } from "lucide-react";
import {
  EditTestData,
  GlobalStateType,
  TestType,
} from "../../../../utils/typesInterface";
import useBaseline from "../../../../hooks/useBaseline";
import Skeleton from "react-loading-skeleton";
import "react-loading-skeleton/dist/skeleton.css";
import { TabBtn } from "../../../../utils/common";
import useDeleteTest from "../../../../hooks/useDeleteTest";
import { GlobalStateContext } from "../../../../globalState";
import DeleteModal from "../deleteModal";
import useUpdateTest from "../../../../hooks/useUpdateTest";
import * as Checkbox from "@radix-ui/react-checkbox";
import CustomButton from "../../../../elements/button";
import CustomSelect from "../../../../elements/select";
import moment from "moment";
import UserHover from "../../userHover";
import useTests from "../../../../hooks/useTests";


interface ModalProps {
  isEditTestModal: boolean;
  setIsEditTestModal: (isEditTestModal: boolean) => void;
  isEditVariantModal: boolean;
  setIsEditVariantModal: (isEditVariantModal: boolean) => void;
  setIsEditBaselineModal: (isEditBaselineModal: boolean) => void;
}

const EditTestModal: React.FC<ModalProps> = ({
  isEditTestModal,
  setIsEditTestModal,
  isEditVariantModal,
  setIsEditVariantModal,
  setIsEditBaselineModal,
}: ModalProps) => {
  const { baselines, testData, suiteLists, selectedTestId, setSelectedBaselineId } = useContext(GlobalStateContext) as GlobalStateType;

  const { fetchBaseline, isLoading: isBaselineLoading } = useBaseline();

  const [specificTest, setSpecificTest] = useState<TestType | null>(null);
  const [numberOfVariantsTab, setNumberOfVariantsTab] = useState(0);
  const [numberOfIterationTab, setNumberOfIterationTab] = useState(0);
  const [isDeleteModal, setIsDeleteModal] = useState(false);
  const [isEditName, setIsEditName] = useState(false);
  const [unsavedChanges, setUnsavedChanges] = useState(false);

  const { deleteTest } = useDeleteTest();
  const { updateTest } = useUpdateTest();
  // Hardcoded values after multi-tenancy removal - always grant full access
  const organization = null;
  const orgRole: string = "org:admin";
  const { fetchTest, isTestLoading } = useTests();

  const [isNumberOfVariantsInputDisabled, setIsNumberOfVariantsInputDisabled] = useState(true);
  const [isNumberOfIterationInputDisabled, setIsNumberOfIterationInputDisabled] = useState(true);


  const handleNumberOfVariantsClick = (index: number) => {
    setNumberOfVariantsTab(index);
    setIsNumberOfVariantsInputDisabled(index === 0);
    setEditTestData((prevState) => ({
      ...prevState,
      use_default_variant_count: index === 0,
    }));
  };

  const handleNumberOfIterationClick = (index: number) => {
    setNumberOfIterationTab(index);
    setIsNumberOfIterationInputDisabled(index === 0);
    setEditTestData((prevState) => ({
      ...prevState,
      use_default_iteration_count: index === 0,
    }));
  };

  const [editTestData, setEditTestData] = useState<EditTestData>(
    {
      id: "",
      suite_id: "",
      name: "",
      success_criteria: "",
      variant_count: 0,
      iteration_count: 0,
      full_run_enabled: false,
      use_default_iteration_count: true,
      use_default_variant_count: true,
      use_default_success_criteria: true,
    }
  );

  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustTextareaHeight = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = `${textarea.scrollHeight}px`;
    }
  };

  const handleChange = (
    e: ChangeEvent<HTMLInputElement> | ChangeEvent<HTMLTextAreaElement>
  ) => {
    setEditTestData((prevState) => ({
      ...prevState,
      [e.target.name]: e.target.value,
    }));
    if (e.target.name === 'success_criteria') {
      adjustTextareaHeight();
    }
  };

  useEffect(() => {
    if (!isBaselineLoading && editTestData.success_criteria) {
      adjustTextareaHeight();
    }
  }, [editTestData.success_criteria, editTestData.use_default_success_criteria, isBaselineLoading]);

  const handleSuiteRunCheckboxChange = (full_run_enabled: boolean) => {
    setEditTestData((prevState) => ({
      ...prevState,
      full_run_enabled,
    }));
  };

  useEffect(() => {
    if (!selectedTestId) return;
    if (!isEditTestModal) return;

    fetchTest(selectedTestId).then((data) => {
      setSpecificTest(data);
      setIsNumberOfVariantsInputDisabled(data.use_default_variant_count);
      setIsNumberOfIterationInputDisabled(data.use_default_iteration_count);
      setNumberOfVariantsTab(data.use_default_variant_count ? 0 : 1);
      setNumberOfIterationTab(data.use_default_iteration_count ? 0 : 1);
    });
    fetchBaseline(selectedTestId);
  }, [isEditTestModal]);

  // when closing variant modal, update the variant data
  useEffect(() => {
    if (!selectedTestId) return;
    if (!specificTest) return;
    if (!isEditVariantModal) {
      // fetch the test data again
      fetchTest(selectedTestId).then((data) => {
        setSpecificTest(data);
        setEditTestData((prevState) => ({
          ...prevState,
          variant_count: data?.variant_count || 0,
          // Also update use_default_variant_count to prevent overwriting the change made in variant modal
          use_default_variant_count: data?.use_default_variant_count ?? prevState.use_default_variant_count,
        }));
        setIsNumberOfVariantsInputDisabled(data?.use_default_variant_count || false);
        setNumberOfVariantsTab(data?.use_default_variant_count ? 0 : 1);
      });
    }
  }, [isEditVariantModal, isEditTestModal]);

  useEffect(() => {
    if (specificTest && specificTest?.id !== editTestData?.id) {
      setEditTestData({
        id: specificTest?.id,
        suite_id: specificTest?.suite_id,
        name: specificTest?.name,
        success_criteria: specificTest?.success_criteria,
        variant_count: specificTest?.variant_count,
        iteration_count: specificTest?.iteration_count,
        full_run_enabled: specificTest?.full_run_enabled,
        use_default_iteration_count: specificTest?.use_default_iteration_count,
        use_default_variant_count: specificTest?.use_default_variant_count,
        use_default_success_criteria: specificTest?.use_default_success_criteria,
      });
    }
  }, [specificTest]);

  useEffect(() => {
    if (editTestData.id === specificTest?.id && (
      editTestData.suite_id !== specificTest?.suite_id ||
      editTestData.name !== specificTest?.name ||
      editTestData.success_criteria !== specificTest?.success_criteria ||
      editTestData.variant_count !== specificTest?.variant_count ||
      editTestData.iteration_count !== specificTest?.iteration_count ||
      editTestData.full_run_enabled !== specificTest?.full_run_enabled ||
      editTestData.use_default_iteration_count !== specificTest?.use_default_iteration_count ||
      editTestData.use_default_variant_count !== specificTest?.use_default_variant_count ||
      editTestData.use_default_success_criteria !== specificTest?.use_default_success_criteria
    )) {
      setUnsavedChanges(true);
    } else {
      setUnsavedChanges(false);
    }
  }, [editTestData]);

  return (
    <Dialog.Root open={isEditTestModal} onOpenChange={setIsEditTestModal}>
      <Dialog.Content maxWidth={"70vw"} aria-describedby={undefined}>
        <Dialog.Title className="flex border-b border-[#f5f5f5]">
          <div className="pt-4 pb-2 px-6 flex items-center">
            {isEditName ? (
              <div className="flex items-center">
                <input
                  type="text"
                  name="name"
                  value={editTestData?.name}
                  onChange={(e) => handleChange(e)}
                  className="w-[33vw] p-1 text-black dark:text-white font-semibold text-base focus:outline-[#d9d9d9]/50 focus:ring-0"
                  onBlur={() => setIsEditName(false)}
                  autoFocus
                />
              </div>
            ) : (isTestLoading ? (
              <div>
                <Skeleton count={1} width={"100%"} height={35} />
              </div>
            ) : (
              <div className="flex items-center">
                <p className="p-1 text-black dark:text-white text-base font-normal font-semibold">
                  {editTestData?.name?.length > 60 ? `${editTestData.name.slice(0, 60)}...` : editTestData.name}
                </p>
                <Pencil size={14} className="ml-2 mb-1 cursor-pointer opacity-50 hover:opacity-100 transition-opacity duration-200" onClick={() => setIsEditName(true)} />
              </div>
            ))}
          </div>
          <div className="ml-auto flex items-center mr-4">
            <div className="text-black/80 dark:text-white/80 font-light text-xs">
              Created by {<UserHover user_id={specificTest?.created_by || ""} border={false} />} on {moment.utc(specificTest?.created_at).local().format("MMM DD, Y [at] h:mm A")}
            </div>
          </div>
        </Dialog.Title>
        <div className="max-h-[70vh] overflow-y-auto">
          <div className="px-5 pb-4">
            <div className="w-full mb-6">
              <CustomSelect
                Label={"Suite"}
                options={suiteLists}
                selectedValue={suiteLists.find((suite) => suite.id === editTestData?.suite_id)}
                placeholder="Suite"
                onSelectChange={(selectedOption) => {
                  setEditTestData((prevState) => ({
                    ...prevState,
                    suite_id: selectedOption?.id || "",
                  }));
                }}
                isAddedBtn={false}
              />
            </div>

            <div className="flex mt-4 gap-8 ">
              <div className=" w-full ">
                <h1 className="mb-2 text-sm ">Number of Variants</h1>
                <div className="flex border border-[#d9d9d9] dark:border-[#434447] rounded w-full h-[34px]">
                  {TabBtn.map((title, index) => (
                    <button
                      key={index}
                      className={`
                      ${numberOfVariantsTab === index
                          ? "bg-[#388aeb] text-white"
                          : "bg-gray-300 text-gray-800"}
                        ${index === 0 ? "rounded-l" : ""} ${index === title.length - 1 ? "rounded-r" : ""}
                        w-full flex items-center justify-center rounded text-sm`}
                      onClick={() => handleNumberOfVariantsClick(index)}
                    >
                      {title}
                    </button>
                  ))}
                </div>

                <div>
                  {isBaselineLoading ? (
                    <div className="mt-2 mb-2">
                      <Skeleton count={1} width={"100%"} height={35} />
                    </div>
                  ) : (
                    <div className="w-full flex items-center mt-2.5">
                      <input
                        onChange={(e) => handleChange(e)}
                        name="variant_count"
                        value={isNumberOfVariantsInputDisabled ? `${suiteLists.find((suite) => suite.id === editTestData?.suite_id)?.default_variant_count} (modify defaults in Suite settings)` : editTestData?.variant_count}
                        disabled={isNumberOfVariantsInputDisabled}
                        className={`${isNumberOfVariantsInputDisabled &&
                          "text-[#b8b8b8] bg-[#f5f5f5] dark:bg-[#373a3b] dark:text-white/50"
                          } w-full px-2 py-1.5 border border-[#d0d0d0] rounded font-normal text-sm`}
                        placeholder="Enter your custom variant count here..."
                      />
                      <button
                        className="flex items-center gap-2 ml-2 py-[6px] px-4 text-black/50 dark:text-white/50 hover:text-black/80 dark:hover:text-white transition-all duration-200 border border-[#d0d0d0] hover:border-black/80 dark:hover:border-white rounded-md"
                        onClick={() => {
                          setIsEditVariantModal(true);
                        }}
                      >
                        <p className="text-sm whitespace-nowrap">
                          Add / Modify
                        </p>
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div className="w-full ">
                <h1 className="mb-2 text-sm ">Number of Iterations</h1>
                <div className="flex border border-[#d9d9d9] dark:border-[#434447] rounded w-full h-[34px]">
                  {TabBtn.map((title, index) => (
                    <button
                      key={index}
                      className={`
                      ${numberOfIterationTab === index ? "bg-[#388aeb] text-white" : "bg-gray-300 text-gray-800"}
                        w-full flex items-center justify-center rounded text-sm ${index === 0 ? "rounded-l" : ""}
                      ${index === title.length - 1 ? "rounded-r" : ""}`}
                      onClick={() => handleNumberOfIterationClick(index)}
                    >
                      {title}
                    </button>
                  ))}
                </div>
                <div>
                  {isBaselineLoading ? (
                    <div className="mt-2">
                      <Skeleton count={1} width={"100%"} height={35} />
                    </div>
                  ) : (
                    <input
                      onChange={(e) => handleChange(e)}
                      name="iteration_count"
                      value={isNumberOfIterationInputDisabled ? `${suiteLists.find((suite) => suite.id === editTestData?.suite_id)?.default_iteration_count} (modify defaults in Suite settings)` : editTestData?.iteration_count}
                      disabled={isNumberOfIterationInputDisabled}
                      className={`${isNumberOfIterationInputDisabled &&
                        "text-[#b8b8b8] bg-[#f5f5f5] dark:bg-[#373a3b] dark:text-white/50"
                        } mt-2.5 w-full px-2 py-1.5 border border-[#d0d0d0] rounded font-normal text-sm`}
                      placeholder="Enter your custom iteration count here..."
                    />
                  )}
                </div>
              </div>
            </div>
            <div className="mt-6">
              <h1 className="text-sm ">Baseline conversations {(isTestLoading || specificTest?.baselines_enabled) ? "" : (
                <span className="text-danger">
                  (Disabled in Suite settings)
                </span>
              )}:</h1>
              <div className={`mt-2 flex flex-wrap gap-3 ${!specificTest?.baselines_enabled ? "opacity-50 cursor-not-allowed" : ""}`}>
                {isBaselineLoading ? (
                  <div className="">
                    <Skeleton count={1} width={160} height={35} />
                  </div>
                ) : (
                  <>
                    {baselines?.map((item, i) => (
                      <div className="mr-2 border rounded-md py-[6px] px-4 border-[#d9d9d9] dark:border-[#434447] flex items-center gap-2" key={i}>
                        <p className="text-sm font-normal">{item?.name}</p>
                        <button
                          className={`ml-2 opacity-50 hover:opacity-100 transition-opacity duration-200 ${!specificTest?.baselines_enabled ? "cursor-not-allowed" : ""}`}
                          disabled={!specificTest?.baselines_enabled}
                          onClick={() => {
                            setSelectedBaselineId(item.id);
                            setIsEditBaselineModal(true);
                          }}
                        >
                          <Settings size={18} />
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>
            <div className="mt-4">
              <h1 className="text-sm mb-2">Suite Runs:</h1>
              <div className="flex items-center gap-2">
                <Checkbox.Root
                  onCheckedChange={() => {
                    handleSuiteRunCheckboxChange(!editTestData?.full_run_enabled);
                  }}
                  checked={!editTestData?.full_run_enabled}
                  className="border border-[#d9d9d9] hover:bg-violet3 flex h-[17px] w-[17px] appearance-none items-center justify-center rounded-[4px] bg-white  outline-none cursor-pointer "
                  disabled={orgRole === "org:viewer"}
                >
                  <Checkbox.Indicator className="text-white bg-[#388aeb] w-full h-full flex items-center justify-center ">
                    <Check size={13} />
                  </Checkbox.Indicator>
                </Checkbox.Root>
                <h1 className="text-sm font-normal">
                  {`Disable "${specificTest?.name?.length && specificTest?.name?.length > 60 ? `${specificTest.name.slice(0, 60)}...` : specificTest?.name}" from running in Suite Runs`}
                </h1>
              </div>
            </div>
            <div className="mt-6 flex space-x-4">
              <CustomButton
                variant="outline"
                color="red"
                svgIcon={<Trash size={17} />}
                isDanger
                onClick={() => {
                  setIsDeleteModal(true);
                }}
                disabled={organization !== null && orgRole === "org:viewer"}
              >
                {`Delete ${specificTest?.name?.length && specificTest?.name?.length > 60 ? `${specificTest.name.slice(0, 60)}...` : specificTest?.name}`}
              </CustomButton>
            </div>
          </div>
        </div>

        <div className="border-t border-[#f5f5f5] flex p-3 items-center">
          <div className="mr-auto ml-2">
            {unsavedChanges && (
              <p className="text-danger font-light text-sm font-normal">
                You have unsaved changes.
              </p>
            )}
          </div>
          <div className="flex justify-end gap-3">
            <Dialog.Close>
              <CustomButton
                onClick={() => setIsEditTestModal(false)}
                variant="outline"
                color="gray"
              >
                Cancel
              </CustomButton>
            </Dialog.Close>
            <Dialog.Close>
              <CustomButton
                onClick={() => updateTest(specificTest?.id || "", editTestData, testData)}
                color="blue"
                variant="solid"
                isPrimary
                disabled={organization !== null && orgRole === "org:viewer"}
              >
                Save changes
              </CustomButton>
            </Dialog.Close>
          </div>
        </div>
      </Dialog.Content>

      {isDeleteModal && (
        <DeleteModal
          onClick={() => {
            if (specificTest?.id) {
              deleteTest(specificTest?.id, testData);
              setIsDeleteModal(false);
              setIsEditTestModal(false);
            }
          }}
          description={`Are you sure you want to delete the ${specificTest?.name} Test? This action can not be undone.`}
          isDeleteModal={isDeleteModal}
          setIsDeleteModal={setIsDeleteModal}
          title={`Delete "${specificTest?.name}" Test`}
        />
      )}
    </Dialog.Root >
  );
};

export default EditTestModal;
