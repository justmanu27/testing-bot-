import type { ButtonProps } from "antd";
import { Button as AntdButton } from "antd";
import clsx from "clsx";

import style from "./button.module.css";

export default function Button({
  variant = "secondary",
  text,
  button,
}: {
  variant?: "primary" | "secondary";
  text: string;
  button?: ButtonProps;
}) {
  return (
    <AntdButton {...button} className={clsx(style[variant], button?.className)}>
      {text}
    </AntdButton>
  );
}
