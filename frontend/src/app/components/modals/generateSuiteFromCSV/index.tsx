import { Dialog, Flex } from "@radix-ui/themes";
import React from "react";
import CustomButton from "../../../../elements/button";
import { MousePointerClick, File } from "lucide-react";
import CustomInput from "../../../../elements/input";
import { SuiteType } from "../../../../utils/typesInterface";

interface ModalProps {
  isGenerateSuiteFromCSVModal: boolean;
  setIsGenerateSuiteFromCSVModal: (value: boolean) => void;
  onSubmit: (file: File, suiteName: string, suiteId?: string) => void;
  existingSuite?: SuiteType;
  interactionType: string;
}

const GenerateSuiteFromCSVModal: React.FC<ModalProps> = ({
  isGenerateSuiteFromCSVModal,
  setIsGenerateSuiteFromCSVModal,
  onSubmit,
  existingSuite,
  interactionType,
}: ModalProps) => {
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [isDragActive, setIsDragActive] = React.useState(false);
  const [suiteName, setSuiteName] = React.useState<string>("");

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setSelectedFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    const file = e.dataTransfer.files?.[0];
    if (file && file.type === 'text/csv') {
      setSelectedFile(file);
    }
  };

  return (
    <Dialog.Root open={isGenerateSuiteFromCSVModal} onOpenChange={setIsGenerateSuiteFromCSVModal}>
      <Dialog.Content maxWidth={"700px"} aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b  dark:border-[#434447] h-[56px] flex items-center px-5 ">
            <p className=" text-black text-base font-semibold dark:text-white">
              {existingSuite ? `Add Tests to existing Suite: ${existingSuite.name}` : "Generate Suite from CSV"}
            </p>
          </div>
        </Dialog.Title>

        <div className="px-4 pt-2 pb-4">
          <div className="border border-primary bg-primary/40 px-4 rounded-lg flex items-center py-3.5 mb-6">
            <p className="text-black text-sm font-normal dark:text-white">
              The structure of your existing Test recordings will be used to automatically generate the recordings
              for each new Test. Upon running a generated Test for the first time, the results will automatically
              Pass and be saved to the Test as its first Baseline.
            </p>
          </div>

          {existingSuite ? null : (
            <CustomInput
              className="w-1/2 mb-8"
              label="Suite Name"
              placeholder="Enter Suite name (optional)"
              value={suiteName}
              onChange={setSuiteName}
            />
          )}

          <p className="text-sm">
            Upload a CSV file with a new row of questions for each Test (
            <a
              className="text-[#388AEB] hover:underline"
              href={`/resources/sample_suite_gen_${interactionType}.csv`}
              download
            >
              download the sample CSV file
            </a>
            ).
          </p>

          <div className="mt-4">
            <label
              htmlFor="csvUpload"
              className={`block group p-4 border border-dashed hover:shadow-md rounded-lg cursor-pointer transition-all duration-300
                ${isDragActive ? 'bg-[#f0f0f0]' : ''}
                ${selectedFile ? 'bg-[#f0f0f0]' : ''}
              `}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <input
                id="csvUpload"
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                className="hidden"
              />
              <div className="text-center">
                {selectedFile ? (
                  <>
                    <p className="text-sm mb-1 flex items-center gap-1 justify-center">
                      <File size={16} />
                      {selectedFile.name}
                    </p>
                    <p className="text-xs text-black/60 group-hover:text-black/80 transition-all duration-300">
                      Click to change file
                    </p>
                  </>
                ) : (
                  <p className="text-sm flex items-center gap-1 justify-center">
                    <MousePointerClick size={16} />
                    Click to select file or drop here
                  </p>
                )}
              </div>
            </label>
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
                onClick={() => {
                  if (!selectedFile) return;
                  onSubmit(selectedFile, suiteName, existingSuite?.id);
                }}
                variant="solid"
                color="blue"
                isPrimary
                disabled={!selectedFile}
              >
                {existingSuite ? "Add Tests" : "Generate Suite"}
              </CustomButton>
            </Dialog.Close>
          </Flex>

        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
};

export default GenerateSuiteFromCSVModal;
