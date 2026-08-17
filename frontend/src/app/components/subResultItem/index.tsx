import moment from "moment";
import useSuiteRuns from "../../../hooks/useSuiteRuns";
import { useState } from "react";
import { Pencil, NotebookPen, Trash } from "lucide-react";
import { Dialog } from "@radix-ui/themes";
import StatusBar from "../statusBar";
import DeleteModal from "../modals/deleteModal";
import { SuiteRunType, TestRunType } from "../../../utils/typesInterface";

interface ResultProps {
  title: string;
  runData: SuiteRunType | TestRunType;
  viewDetailsHandler: () => void;
  isSuiteRun: boolean;
  onDeleteComplete?: () => void;
}

const SubResultItem: React.FC<ResultProps> = ({
  title,
  runData,
  viewDetailsHandler,
  isSuiteRun,
  onDeleteComplete,
}) => {
  const { updateSuiteRun } = useSuiteRuns();
  const [isEditName, setIsEditName] = useState(false);
  const [name, setName] = useState(title);
  const [isNotesModalOpen, setIsNotesModalOpen] = useState(false);

  const handleSaveName = () => {
    if (isSuiteRun) {
      const suiteRun = runData as SuiteRunType;
      updateSuiteRun(suiteRun.id, name, suiteRun.description || "");
    }
  }

  if (isSuiteRun) {
    const suiteRun = runData as SuiteRunType;
    return (
      <div className="flex w-full border rounded-lg border-[#d0d0d0] p-3 text-md items-center gap-2">
        <div className="flex w-full items-center">
          {isEditName ? (
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full mr-8 py-1 text-sm focus:outline-[#d9d9d9]/50 focus:ring-0"
              onBlur={() => {
                setIsEditName(false);
                handleSaveName();
              }}
              autoFocus
            />
          ) : (
            <p className="text-sm pr-1 flex items-center">
              {name}
              <Pencil size={12} className="ml-2 cursor-pointer opacity-50 hover:opacity-100 transition-opacity duration-200" onClick={() => setIsEditName(true)} />
            </p>
          )}
          <StatusBar status={suiteRun.status} passRate={suiteRun.pass_rate} statusInfo={suiteRun.status_info} completedCount={suiteRun.completed_evaluations} totalCount={suiteRun.total_evaluations} />
        </div>
        <div className="flex w-full items-center">
          <div className="flex items-center gap-2">
            <ViewDetailsButton viewDetailsHandler={viewDetailsHandler} />
            <NotesModal runData={{ id: suiteRun.id, name: suiteRun.name || '', description: suiteRun.description || '' }} title={title} isNotesModalOpen={isNotesModalOpen} setIsNotesModalOpen={setIsNotesModalOpen} />
            <DeleteSubResultButton
              specificSuiteRun={suiteRun}
              isSuiteRun={isSuiteRun}
              onDeleteComplete={onDeleteComplete}
            />
          </div>
          <StartTime startTime={suiteRun.created_at} status={suiteRun.status || ''} completedAt={suiteRun.completed_at} />
        </div>
      </div>
    );
  } else {
    const testRun = runData as TestRunType;
    return (
      <div className="flex w-full border rounded-lg border-[#d0d0d0] p-3 text-md items-center">
        <div className="flex w-full items-center">
          <p className="text-sm pr-1">{title}</p>
        </div>
        <div className="flex w-full items-center gap-2">
          <StatusBar status={testRun.status} passRate={testRun.pass_rate} statusInfo={testRun.status_info} />
          <ViewDetailsButton viewDetailsHandler={viewDetailsHandler} />
        </div>
      </div>
    )
  }
};

export const DeleteSubResultButton = ({
  specificSuiteRun,
  isSuiteRun,
  onDeleteComplete,
}: {
  specificSuiteRun: SuiteRunType;
  isSuiteRun: boolean;
  onDeleteComplete?: () => void;
}) => {
  const [isDeleteModal, setIsDeleteModal] = useState(false);
  const { deleteSuiteRun } = useSuiteRuns();

  return (
    <>
      <button
        className={`border border-[#d0d0d0] rounded-lg p-1.5 text-black/50 hover:text-danger hover:border-danger hover:bg-dangerLight dark:border-white/20 dark:text-white/50 dark:hover:text-dangerLight dark:hover:bg-danger dark:hover:border-dangerLight transition-all duration-200`}
        onClick={() => setIsDeleteModal(true)}
      >
        <Trash size={14} />
      </button>
      {isDeleteModal && (
        <DeleteModal
          onClick={() => {
            deleteSuiteRun(specificSuiteRun.id, onDeleteComplete);
            setIsDeleteModal(false);
          }}
          description={`Are you sure you want to delete this ${isSuiteRun ? "Suite Run" : "Test Run"}? This will delete all of the ${isSuiteRun ? "Suite Run's" : "Test Run's"} corresponding Test Run data. This action cannot be undone.`}
          isDeleteModal={isDeleteModal}
          setIsDeleteModal={setIsDeleteModal}
          title={`Delete ${isSuiteRun ? "Suite Run" : "Test Run"}`}
        />
      )}
    </>
  )
}

export const ViewDetailsButton = ({ viewDetailsHandler, text, icon }: { viewDetailsHandler: () => void, text?: string, icon?: React.ReactNode }) => {
  return (
    <button
      className="whitespace-nowrap justify-left cursor-pointer flex items-center gap-2 text-xs xl:text-sm border border-[#d0d0d0] dark:border-white/20 dark:hover:border-white/50 text-black/80 dark:text-white/80 px-2 py-1 rounded-lg hover:border-black/50 hover:text-black dark:hover:text-white transition-all duration-200"
      onClick={viewDetailsHandler}
    >
      {icon}
      {text || "View details"}
    </button>
  )
}

const StartTime = ({ startTime, status, completedAt }: { startTime: string, status: string, completedAt: string }) => {
  return (
    <div className="flex flex-row text-xs xl:text-sm ml-auto items-center text-center whitespace-nowrap">
      <p className="mr-4">
        {moment.utc(startTime).local().format("MMM DD [at] h:mm A")}
      </p>
      {completedAt && status !== "Running" && (
        <p className="font-light">
          (finished in {moment.duration(moment(completedAt).diff(moment(startTime))).humanize()})
        </p>
      )}
      {!completedAt && status !== "Running" && (
        <p className="font-light">
          (did not finish running)
        </p>
      )}
      {!completedAt && status == "Running" && (
        <p className="font-light">
          (elapsed time: {moment.duration(moment().diff(moment.utc(startTime))).humanize()})
        </p>
      )}
    </div>
  )
}

interface NotesModalProps {
  runData: {
    id: string;
    name: string;
    description: string;
  };
  title: string;
  isNotesModalOpen: boolean;
  setIsNotesModalOpen: (open: boolean) => void;
}

const NotesModal = ({ runData, title, isNotesModalOpen, setIsNotesModalOpen }: NotesModalProps) => {
  const [notes, setNotes] = useState(runData.description || "");
  const { updateSuiteRun } = useSuiteRuns();

  const handleSaveNotes = () => {
    updateSuiteRun(runData.id, runData.name, notes);
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) { // When modal is closing
      handleSaveNotes();
    }
    setIsNotesModalOpen(open);
  };

  return (
    <Dialog.Root open={isNotesModalOpen} onOpenChange={handleOpenChange}>
      <Dialog.Trigger>
        <button className={`border border-[#d0d0d0] dark:border-white/20 rounded-lg p-1.5 text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white hover:border-black/50 dark:hover:border-white/50 transition-all duration-200
          ${notes ? "bg-[#d0d0d0]/30 border-black/30 dark:border-white/50" : ""}`}>
          <NotebookPen size={14} />
        </button>
      </Dialog.Trigger>
      <Dialog.Content
        style={{
          width: "30vw",
          height: "30vh",
          maxWidth: "30vw",
          maxHeight: "30vh",
        }}
        className="overflow-hidden"
        aria-describedby={undefined}
      >
        <div className="p-4 text-sm font-semibold">
          Add notes to {title}
        </div>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="w-full h-full focus:outline-none focus:ring-1 focus:ring-[#d9d9d9] p-4 text-sm border-t border-[#d0d0d0]"
          placeholder="Enter your notes here..."
        />
      </Dialog.Content>
    </Dialog.Root>
  );
};

export default SubResultItem;
