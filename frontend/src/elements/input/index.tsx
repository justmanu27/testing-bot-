"use client";

import { TextField } from "@radix-ui/themes";
import React from "react";

type InputType = "text" | "password" | "email" | "number";
type ResponsiveSize = "1" | "2" | "3";
interface InputProps {
  type?: InputType;
  label?: string;
  placeholder?: string;
  onChange?: (value: string) => void;
  size?: ResponsiveSize;
  className?: string;
  disabled?: boolean;
  value?: string;
  name?: string;
  autoFocus?: boolean;
}

const CustomInput: React.FC<InputProps> = ({
  type = "text",
  label,
  placeholder,
  onChange,
  size = "2",
  className,
  disabled,
  value,
  name,
  autoFocus = false,
}) => {

  return (
    <div>
      {label && (
        <label className="block font-poppins text-sm font-normal mb-2">
          {label}
        </label>
      )}
      <TextField.Root
        className={`${className && className} font-poppin !text-black dark:!text-white`}
        size={size}
        type={type}
        onChange={(e) => onChange && onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        value={value}
        name={name}
        autoFocus={autoFocus}
      >
      </TextField.Root>
    </div >
  );
};

export default CustomInput;
