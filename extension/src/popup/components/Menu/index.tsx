import { useContext } from "react";

import type { MenuProps } from "antd";
import { Dropdown } from "antd";
import clsx from "clsx";
import { motion } from "framer-motion";
import { useLocation, useNavigate } from "react-router-dom";

import MenuIcon from "@assets/buttonsIcons/menuIcon.svg";

import { modalContext } from "../../context/modalContext";
import styles from "./menu.module.css";

export default function Menu() {
  const { state } = useLocation();
  const { openModal } = useContext(modalContext);

  const navigate = useNavigate();

  const items: MenuProps["items"] = [
    {
      key: "1",
      label: "Show Tips",
      onClick: openModal,
    },
    {
      key: "2",
      label: "Logout",
      async onClick() {
        try {
          navigate("/");
          localStorage.clear();
        } catch (error) {
          console.error(`Error logging out: ${error}`);
        }
      },
    },
  ];
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{
        duration: 0.5,
        ease: "easeInOut",
        delay: state?.showSplash ? 0.25 : 0,
      }}
      className={clsx(styles.menu, "flex")}
    >
      <Dropdown
        overlayClassName="dashboard-menu"
        trigger={["click"]}
        menu={{ items }}
        placement="bottomRight"
        arrow={{ pointAtCenter: true }}
      >
        <MenuIcon />
      </Dropdown>
    </motion.div>
  );
}
