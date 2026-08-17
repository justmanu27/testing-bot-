import { Dialog, Flex } from "@radix-ui/themes";
import React, { useContext, useEffect } from "react";
import { EnvironmentType, GlobalStateType } from "../../../../../utils/typesInterface";
import CustomButton from "../../../../../elements/button";
import CustomInput from "../../../../../elements/input";
import { handleExtensionButtonClick } from "../../../../../utils/extension";
import Image from "next/image";
import useUpdateEnvironment from "../../../../../hooks/useUpdateEnvironment";
import { GlobalStateContext } from "../../../../../globalState";
import { CircleCheck, CircleX, AppWindow } from "lucide-react";
import useEnvironment from "../../../../../hooks/useEnvironment";
import Skeleton from "react-loading-skeleton";

interface ModalProps {
  isEditAutoLoginModal?: boolean;
  setIsEditAutoLoginModal: (isDeleteModal: boolean) => void;
  chosenEnvironment: EnvironmentType;
}

const EditAutoLoginModal: React.FC<ModalProps> = ({
  isEditAutoLoginModal,
  setIsEditAutoLoginModal,
  chosenEnvironment,
}: ModalProps) => {
  const { environmentLists, setSelectedEnvironment, selectedBot } = useContext(GlobalStateContext) as GlobalStateType;

  const [localChosenEnvironment, setLocalChosenEnvironment] = React.useState<EnvironmentType>(chosenEnvironment);

  const [loginURL, setLoginURL] = React.useState<string>((localChosenEnvironment as EnvironmentType).auth_url || "");
  const [isFirstTime, setIsFirstTime] = React.useState<boolean>((localChosenEnvironment as EnvironmentType).auth_url == undefined);
  const [tutorialSlide, setTutorialSlide] = React.useState<number>(0);
  const [isGetURLModal, setIsGetURLModal] = React.useState<boolean>(false);

  const [credentials, setCredentials] = React.useState<string[]>([]);

  const { updateAuthUrl } = useUpdateEnvironment();
  // Hardcoded getToken after multi-tenancy removal
  const getToken = async () => "";
  const { fetchSpecificEnvironment, fetchAuthReplay, isAuthReplayLoading } = useEnvironment(setSelectedEnvironment);

  const tutorialData = [
    { image: "AutoLoginTutorial1.svg", text: "Auto-Login will detect if the Test Run replaying process is blocked due to a login page. If you have configured Auto-Login for the running Environment, bottest.ai automatically replays your login recording to authenticate you and continue the Test.", danger_text: "There are some limitations to Auto-Login, and it's important to review them before recording your login flow." },
    { image: "AutoLoginTutorial2.svg", text: "Accounts using Multi-Factor Authentication (MFA) won't work, since the code you enter each time you authenticate will be different.", danger_text: "This includes any authentication flows that require a code from a mobile device, authenticator app, email, or other method that will change each time you log in." },
    { image: "AutoLoginTutorial3.svg", text: "Any tool that prefills a Username, Email, Password or any other fields can be used, but should not be relied on while recording your login flow. For example: Google Password Manager, LastPass, 1Password, etc.", danger_text: "While recording, you should first delete the text that is prefilled, and then afterwards type in your credentials into the now empty fields." },
    { image: "AutoLoginTutorial4.svg", text: "If you're using Google Login (or logging in via a social provider), you will need to be mindful of whether you are planning on running Tests from the bottest.ai cloud or just from your browser.", danger_text: "While not fully signing out when running Tests from your browser will work, in order to allow running Tests in the cloud you will need to record the full login flow as if it were from a unique device." },
    { image: "AutoLoginTutorial5Temp.svg", text: "The bottest.ai Chrome Extension can only record activity happening on one tab at a time. If your login flow requires opening additional windows or tabs, you will not be able to record the login flow.", danger_text: "Ability to record login flow across multiple tabs is coming soon. Please reach out to support@bottest.ai for assistance or questions." },
  ]

  const nextSlide = () => {
    if (tutorialSlide < tutorialData.length - 1) {
      setTutorialSlide(tutorialSlide + 1);
    } else {
      setIsFirstTime(false);
    }
  }

  const backSlide = () => {
    if (tutorialSlide > 0) {
      setTutorialSlide(tutorialSlide - 1);
    }
  }

  const handleRecord = async () => {
    if (!localChosenEnvironment || !localChosenEnvironment.id) return;

    // first update environment with new auth url
    updateAuthUrl(localChosenEnvironment.id, loginURL, environmentLists);

    const token = await getToken();

    handleExtensionButtonClick({
      type: "recordLogin",
      initialURL: loginURL,
      environmentId: localChosenEnvironment.id,
      token: token,
    });
  };

  const handleTestLogin = async () => {
    if (!localChosenEnvironment || !localChosenEnvironment.id) return;

    const token = await getToken();

    handleExtensionButtonClick({
      type: "testLogin",
      initialURL: loginURL,
      environmentId: localChosenEnvironment.id,
      token: token,
    });
  };

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (localChosenEnvironment?.id) {
        fetchSpecificEnvironment(localChosenEnvironment.id).then((data) => {
          setLocalChosenEnvironment(data);
        });
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };

  }, [selectedBot, fetchSpecificEnvironment]);

  useEffect(() => {
    if (localChosenEnvironment?.has_auth_replay) {
      // create set (no duplicates)
      let credentialsSet = new Set<string>();

      fetchAuthReplay(localChosenEnvironment.id).then((data) => {
        for (const event of data.auth_replay_json.events) {
          if (event.type === "keyup" && event.content) {
            credentialsSet.add(event.content);
          }
        }

        setCredentials(Array.from(credentialsSet));
      });
    }
  }, [localChosenEnvironment])


  return (
    <Dialog.Root open={isEditAutoLoginModal} onOpenChange={setIsEditAutoLoginModal}>
      <Dialog.Content maxWidth={"800px"} aria-describedby={undefined}>
        <Dialog.Title>
          <div className="border-b border-[#f5f5f5] dark:border-b dark:border-[#434447] flex items-center px-5 py-6">
            <p className=" text-black text-base font-semibold dark:text-white">
              Set up Auto-Login for {localChosenEnvironment.name}
            </p>
          </div>
        </Dialog.Title>
        {isFirstTime ? (
          <div className="px-5 pt-2 pb-7 flex flex-col space-y-6 h-[550px]">
            <Image
              src={`/assets/autoLoginTutorial/${tutorialData[tutorialSlide].image}`}
              width={800}
              height={400}
              alt="Auto-Login Tutorial Image"
            />
            <p className="text-black font-normal text-sm dark:text-white ">
              {tutorialData[tutorialSlide].text}
            </p>
            <p className="text-danger font-normal text-sm">
              {tutorialData[tutorialSlide].danger_text}
            </p>
          </div>
        ) : (
          <div className="px-5 pt-2 pb-7 flex flex-col space-y-6">
            <div className="bg-dangerLight border border-danger p-4 rounded-lg flex items-center">
              <p className="text-danger font-normal text-sm">
                bottest.ai securely encrypts your credentials both in transit and at rest. Regardless, it&apos;s highly recommended to setup specific account credentials on your chatbot site for bottest.ai,
                and to not re-use your personal account credentials.
              </p>
            </div>
            <p className="text-black font-normal text-sm dark:text-white ">
              Auto-Login uses AI to detect if the Test Run replaying process is blocked due to a login page.
              If you have configured Auto-Login for the running Environment, bottest.ai automatically replays
              your login recording to authenticate you and continue the Test.
            </p>

            {localChosenEnvironment?.has_auth_replay ? (
              <div className="flex flex-row gap-2">
                <div className="flex items-center text-sm border rounded-lg px-2 py-1 gap-1 border-success bg-successLight text-black/80">
                  <CircleCheck size={14} />
                  Recorded
                </div>

                {isAuthReplayLoading ? (
                  <div className="flex items-center gap-2 ml-2">
                    <Skeleton width={350} height={25} />
                  </div>
                ) : (
                  <p className="text-black font-normal text-sm dark:text-white flex items-center gap-2">
                    with credentials: {
                      credentials.map((credential, index) => (
                        <span key={index} className="border rounded-lg px-2 py-1 border-[#d0d0d0] dark:border-[#434447] bg-[#f0f0f0]">{credential}</span>
                      ))
                    }
                  </p>
                )}
              </div>
            ) : (
              <div className="flex w-min whitespace-nowrap items-center text-sm border rounded-lg px-2 py-1 gap-1 border-danger bg-dangerLight text-black/80">
                <CircleX size={14} />
                No Recording
              </div>
            )}

            <div className="w-full flex gap-2">
              <CustomButton
                onClick={handleTestLogin}
                color="gray"
                variant="outline"
                className={`dark:text-white w-1/2 ${!localChosenEnvironment?.has_auth_replay ? "opacity-40 cursor-not-allowed" : ""}`}
                disabled={!localChosenEnvironment?.has_auth_replay}
              >
                Test Auto-Login Recording
              </CustomButton>

              <CustomButton
                onClick={() => setIsGetURLModal(true)}
                color="blue"
                variant="solid"
                isPrimary
                className="dark:text-white w-1/2"
              >
                {localChosenEnvironment?.has_auth_replay ? "Replace Existing Recording" : "Create Recording"}
              </CustomButton>
            </div>
          </div>
        )}
        <div className="border-t border-[#f5f5f5] dark:border-t  dark:border-[#434447]">
          {isFirstTime ? (
            <Flex gap="3" py={"3"} px={"3"} justify="end">
              <CustomButton
                variant="outline"
                color="gray"
                className="dark:text-white"
                onClick={() => { if (tutorialSlide === 0) { setIsFirstTime(false) } else { backSlide() } }}
              >
                {tutorialSlide === 0 ? "Skip Tutorial" : "Back"}
              </CustomButton>
              <CustomButton
                isPrimary
                variant="solid"
                color="blue"
                className="dark:text-white"
                onClick={nextSlide}
              >
                {tutorialSlide < tutorialData.length - 1 ? "Next" : "Done"}
              </CustomButton>
            </Flex>
          ) : (
            <Flex gap="3" py={"3"} px={"3"} justify="end">
              <Dialog.Close>
                <CustomButton
                  variant="outline"
                  color="gray"
                  className="dark:text-white"
                >
                  Close
                </CustomButton>
              </Dialog.Close>
            </Flex>

          )}
        </div>
        {isGetURLModal && (
          <Dialog.Root open={isGetURLModal} onOpenChange={setIsGetURLModal}>
            <Dialog.Content aria-describedby={undefined}>
              <Dialog.Title>
                <div className="border-b border-[#f5f5f5] dark:border-b dark:border-[#434447] flex items-center px-5 py-6">
                  <p className=" text-black text-base font-semibold dark:text-white">
                    Record-Auto-Login for {localChosenEnvironment.name}
                  </p>
                </div>
              </Dialog.Title>
              <div className="flex flex-col gap-2 px-5 pt-2 pb-7">
                <CustomInput
                  className="py-2 w-full dark:bg-transparent  "
                  type="text"
                  label="Login URL"
                  name="url"
                  placeholder="https://yourchatbot.com/sign-in"
                  value={loginURL}
                  onChange={(e) => setLoginURL(e)}
                />
              </div>
              <div className="border-t border-[#f5f5f5] dark:border-t  dark:border-[#434447]">
                <div className="flex gap-2 px-5 py-3 justify-end">
                  <CustomButton
                    variant="outline"
                    color="gray"
                    className="dark:text-white"
                    onClick={() => setIsGetURLModal(false)}
                  >
                    Cancel
                  </CustomButton>
                  <CustomButton
                    onClick={() => { handleRecord(); setIsGetURLModal(false); }}
                    color="blue"
                    variant="solid"
                    isPrimary
                    className="dark:text-white"
                    disabled={loginURL === ""}
                  >
                    <AppWindow size={16} />
                    Start Recording in New Tab
                  </CustomButton>
                </div>
              </div>
            </Dialog.Content>
          </Dialog.Root>
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
};

export default EditAutoLoginModal;
