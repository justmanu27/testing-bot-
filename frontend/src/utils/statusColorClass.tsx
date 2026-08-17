import LoadingSpin from "react-loading-spin";
import { Ban, Check, CircleSlash, Shuffle, X } from "lucide-react";

export default function getColorClass(status: string): string {
  switch (status) {
    case "Running":
      return "#388aeb";
    case "Pass":
      return "#54CA6E";
    case "Fail":
      return "#E1654A";
    case "Error":
      return "#9E0202";
    case "Mixed":
      return "#E7C200";
    case "Skipped":
      return "#212427";
    case "Stopped":
      return "#5F676E";
    default:
      return "";
  }
}

export function getTestItemColorClass(status: string) {
  switch (status) {
    case "Running":
      return {
        backgroundColor: "bg-primary dark:bg-[#232e3b] ",
        text: "Test in progress",
        icon: (
          <LoadingSpin
            size="27px"
            primaryColor="#388aeb"
            secondaryColor="transparent"
            width={"3px"}
          />
        ),
      };
    case "Evaluating":
      return {
        backgroundColor: "bg-primary dark:bg-[#232e3b] ",
        text: "Test in progress",
        icon: (
          <LoadingSpin
            size="27px"
            primaryColor="#388aeb"
            secondaryColor="transparent"
            width={"3px"}
          />
        ),
      };
    case "Pass":
      return {
        backgroundColor: "bg-successLight dark:bg-[#26342e]",
        text: "View full result",
        icon: (
          <div className="bg-[#54CA6E] p-1.5 rounded-2xl flex items-center justify-center ">
            <Check color="#ffffff" size={15} />
          </div>
        ),
      };
    case "Fail":
      return {
        backgroundColor: "bg-dangerLight dark:bg-[#342929]",
        text: "View full result",
        icon: (
          <div className="bg-[#E1654A] p-1.5 rounded-2xl flex items-center justify-center ">
            <X color="#ffffff" size={15} />
          </div>
        ),
      };
    case "Error":
      return {
        backgroundColor: "bg-dangerLight dark:bg-[#342929]",
        text: "View error",
        icon: (
          <svg
            width="26"
            height="26"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect width="24" height="24" rx="12" fill="#E1654A" />
            <path
              d="M12.975 6.185L12.754 14.43H11.139L10.918 6.185H12.975ZM12.006 18.119C11.6547 18.119 11.36 18 11.122 17.762C10.884 17.524 10.765 17.2293 10.765 16.878C10.765 16.5267 10.884 16.232 11.122 15.994C11.36 15.756 11.6547 15.637 12.006 15.637C12.346 15.637 12.635 15.756 12.873 15.994C13.111 16.232 13.23 16.5267 13.23 16.878C13.23 17.2293 13.111 17.524 12.873 17.762C12.635 18 12.346 18.119 12.006 18.119Z"
              fill="white"
            />
          </svg>
        ),
      };
    case "Mixed":
      return {
        backgroundColor: "bg-warningLight dark:bg-warningLight",
        text: "View full result",
        icon: (
          <div className="bg-[#E7C200] p-1.5 rounded-2xl flex items-center justify-center ">
            <Shuffle color="#ffffff" size={15} />
          </div>
        ),
      };
    case "Skipped":
      return {
        backgroundColor: "bg-[#f2f2f2] dark:bg-[#2e3135]",
        text: "No result",
        icon: (
          <div className="bg-[#212427] p-1.5 rounded-2xl flex items-center justify-center ">
            <Ban color="#ffffff" size={15} />
          </div>
        ),
      };
    case "Stopped":
      return {
        backgroundColor: "bg-[#f2f2f2] dark:bg-[#2e3135]",
        text: "View full result",
        icon: (
          <div className="bg-[#212427] p-1.5 rounded-2xl flex items-center justify-center ">
            <CircleSlash color="#ffffff" size={15} />
          </div>
        ),
      };
    default:
      return { backgroundColor: "", text: "" };
  }
};



export function getEvaluationStatusColorClass(evaluation_status: string, test_run_status: string | undefined) {
  if (test_run_status && test_run_status === "Stopped" && evaluation_status === "Running") {
    evaluation_status = "Stopped";
  }

  switch (evaluation_status) {
    case "Running":
      return {
        backgroundColor: "bg-primary",
        text: "Test in progress",
        icon: <LoadingSpin
          size="14px"
          primaryColor="#388aeb"
          secondaryColor="#dde4ee"
          width={"2px"}
        />,
      };
    case "Evaluating":
      return {
        backgroundColor: "bg-primary",
        text: "Evaluating results",
        icon: <LoadingSpin
          size="14px"
          primaryColor="#388aeb"
          secondaryColor="#dde4ee"
          width={"2px"}
        />,
      };
    case "Pass":
      return {
        backgroundColor: "bg-successLight",
        text: "View full result",
        icon: <Check color="#54CA6E" size={16} />,
      };
    case "Fail":
      return {
        backgroundColor: "bg-dangerLight",
        text: "View full result",
        icon: <X color="#E1654A" size={16} />,
      };
    case "Error":
      return {
        backgroundColor: "bg-dangerLight",
        text: "View error",
        icon: (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect width="24" height="24" rx="12" fill="#E1654A" />
            <path
              d="M12.975 6.185L12.754 14.43H11.139L10.918 6.185H12.975ZM12.006 18.119C11.6547 18.119 11.36 18 11.122 17.762C10.884 17.524 10.765 17.2293 10.765 16.878C10.765 16.5267 10.884 16.232 11.122 15.994C11.36 15.756 11.6547 15.637 12.006 15.637C12.346 15.637 12.635 15.756 12.873 15.994C13.111 16.232 13.23 16.5267 13.23 16.878C13.23 17.2293 13.111 17.524 12.873 17.762C12.635 18 12.346 18.119 12.006 18.119Z"
              fill="white"
            />
          </svg>
        ),
      };
    case "Mixed":
      return {
        backgroundColor: "bg-warningLight",
        text: "View full result",
        icon: <Shuffle color="#E7C200" size={16} />,
      };
    case "Skipped":
      return {
        backgroundColor: "bg-[#f2f2f2]",
        text: "No result",
        icon: <Ban color="#212427" size={16} />,
      };
    case "Stopped":
      return {
        backgroundColor: "bg-[#f2f2f2]",
        text: "No result",
        icon: <CircleSlash color="#212427" size={16} />,
      };
    default:
      return { backgroundColor: "", text: "" };
  }
};