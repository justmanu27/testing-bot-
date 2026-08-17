import "./dashboard.css";

import { useContext, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Link, useLocation } from "react-router-dom";
import HomeIcon from "@assets/buttonsIcons/homeIcon.svg";
import ReloadIcon from "@assets/buttonsIcons/reload.svg";
import StartRecordingIcon from "@assets/buttonsIcons/startRecording.svg";
import Button from "@components/Button";
import Modal from "@components/Modal";
import { DashboardSkeleton, SelectSkeleton } from "@components/Skeletons";
import Test from "@components/Test";
import Tour from "@components/Tour";
import useRunAllTests from "@hooks/useRunAllTests";
import useTourModalSteps from "@hooks/useTourModalSteps";
import { useGetAllBotsQuery } from "@lib/Bots";
import { useGetEnvironmentsOfBotQuery } from "@lib/Environments";
import { useGetSuitesOfBotQuery } from "@lib/Suites";
import { useGetTestsQuery } from "@lib/Test";
import { getLocalStorage, setLocalStorage } from "@utils/index";

import { modalContext } from "../../context/modalContext";
import { selectContext } from "../../context/selectValuesContext";
import Splash from "../Splash";
import SelectContainer from "./SelectContainer";

/**
 * Main screen that display the list of tests, and that allow users to create or run tests.
 */
export default function Dashboard() {
  const { selectValues } = useContext(selectContext);

  const { state } = useLocation();
  const { openModal } = useContext(modalContext);
  const [isPhoneTest, setIsPhoneTest] = useState(false);

  const { data: botsRes, isFetched: botsFinishedFetching } =
    useGetAllBotsQuery();
  const { data: botsData = [] } = botsRes || {};

  const currBot =
    botsData && botsData.length === 1
      ? botsData[0]
      : (getLocalStorage("bot") as Bot | undefined) ?? null;

  const { data: environmentsRes, isFetched: environmentsFinishedFetching } =
    useGetEnvironmentsOfBotQuery(selectValues.botsId ?? null);
  const { data: environmentsData = [] } = environmentsRes || {};

  const { data: suitesRes, isFetched: suitesFinishedFetching } =
    useGetSuitesOfBotQuery(selectValues.botsId ?? null);
  const { data: suitesData = [] } = suitesRes || {};

  const showSelectContainer =
    (botsFinishedFetching && botsData.length > 1) ||
    (environmentsFinishedFetching && environmentsData.length > 1) ||
    (suitesFinishedFetching && suitesData.length > 1) || true;

  const showSelectSkeleton =
    (selectValues.botsId && !botsFinishedFetching) ||
    (selectValues.environmentsId && !environmentsFinishedFetching) ||
    (selectValues.suitesId && !suitesFinishedFetching);

  const {
    data: testsData,
    isPending: isPendingTests,
    isRefetching: isRefetchingTests,
  } = useGetTestsQuery(
    selectValues.suitesId ?? undefined,
    selectValues.environmentsId ?? undefined
  );

  const { runAllTests, isDisabled: runAllTestsDisabled } = useRunAllTests();

  const steps = useTourModalSteps(showSelectContainer, testsData);

  const Tests = testsData?.data.map((test: Test) => (
    <Test
      key={test.id}
      name={test.name}
      test={test}
      envId={selectValues.environmentsId ?? undefined}
    />
  ));

  const [dashboardLink, setDashboardLink] = useState<string>("");

  const handleDashboardLinkClick = () => {
    if (
      selectValues &&
      selectValues.botsId &&
      selectValues.suitesId &&
      selectValues.environmentsId
    ) {
      setDashboardLink(
        `https://bottest.ai/app/dashboard?bot_id=${selectValues.botsId}&suite_id=${selectValues.suitesId}&environment_id=${selectValues.environmentsId}`
      );
    }
  };

  useEffect(() => {
    if (
      selectValues.botsId &&
      botsData.find(bot => bot.id === selectValues.botsId)?.interaction_type === "phone"
    ) {
      setIsPhoneTest(true);
    } else {
      setIsPhoneTest(false);
    }
  }, [selectValues.botsId, botsData]);

  useEffect(() => {
    if (currBot && !getLocalStorage("bot")) setLocalStorage("bot", currBot);
  }, [openModal, testsData, isPendingTests, isRefetchingTests, currBot]);

  return (
    <>
      {state?.showSplash ? <Splash key="dashboard" /> : null}

      {testsData?.data.length && !showSelectSkeleton ? (
        <Modal>
          <Tour steps={steps} />
        </Modal>
      ) : null}
      <motion.div
        initial={state?.showSplash ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{
          duration: 0.5,
          ease: "easeInOut",
          delay: state?.showSplash ? 0.25 : 0,
        }}
        className="flex justify-between gap-16 mb-16 w-full overflow-x-auto"
      >
        {showSelectSkeleton ? (
          <SelectSkeleton />
        ) : (
          <SelectContainer show={showSelectContainer} />
        )}
      </motion.div >
      <motion.div
        initial={state?.showSplash ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{
          duration: 0.5,
          ease: "easeInOut",
          delay: state?.showSplash ? 0.25 : 0,
        }}
        className="dashboard"
      >
        {isPendingTests ? <DashboardSkeleton /> : (
          isPhoneTest ? (
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                height: "100%",
              }}
            >
              <p>Phone Tests cannot be ran from the extension.</p>
            </div>
          ) : Tests
        )}
      </motion.div>
      {!isPhoneTest && (
        <motion.div
          className="btn-container justify-between"
          initial={state?.showSplash ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{
            duration: 0.5,
            ease: "easeInOut",
            delay: state?.showSplash ? 0.25 : 0,
          }}
        >
          {selectValues.suitesId && selectValues.environmentsId ? (
            <Link
              replace
              state={{ from: "dashboard" }}
              className="flex-1"
              to="/startRecording"
            >
              <Button
                text="Record new Test"
                variant="primary"
                button={{
                  icon: <StartRecordingIcon />,
                  className: "w-full",
                }}
              />
            </Link>
          ) : (
            <div
              className="flex-1"
            >
              <Button
                text="Record new Test"
                button={{
                  icon: <StartRecordingIcon />,
                  className: "w-full disabled",
                  disabled: true,
                }}
              />
            </div>
          )}
          <a href={dashboardLink} onClick={handleDashboardLinkClick} target="_blank" rel="noopener noreferrer">
            <Button text="View Dashboard" button={{ icon: <HomeIcon /> }} />
          </a>
          {selectValues.suitesId && selectValues.environmentsId && !runAllTestsDisabled ? (
            <Button
              text="Run Suite"
              button={{
                icon: <ReloadIcon />,
                onClick: runAllTests,
              }}
            />
          ) : (
            <Button
              text="Run Suite"
              button={{
                icon: <ReloadIcon />,
                className: "disabled",
                onClick: runAllTests,
                disabled: true,
              }}
            />
          )}
        </motion.div>
      )}
    </>
  );
}
