import type { SVGProps } from "react";

import clsx from "clsx";
import { motion } from "framer-motion";
import HeaderImgDark from "@assets/UI/header-logo-dark.svg";
import HeaderImgLight from "@assets/UI/header-logo-light.svg";

import useTheme from "../../hooks/useTheme";
import styles from "./logo.module.css";

export default function Logo({
  props,
  animation = false,
}: {
  props?: SVGProps<SVGSVGElement>;
  animation?: boolean;
}) {
  const theme = useTheme();

  const HeaderImage = theme === "light" ? HeaderImgLight : HeaderImgDark;

  return (
    <motion.div
      key="logo"
      initial={animation ? { x: 205 } : false}
      animate={animation ? { x: 0 } : false}
      transition={{
        duration: 0.5,
        ease: "easeInOut",
        delay: 0.75,
      }}
      className={clsx("flex", { "justify-center": !animation })}
    >
      <HeaderImage {...props} className={clsx(styles.logo)} />
    </motion.div>
  );
}
