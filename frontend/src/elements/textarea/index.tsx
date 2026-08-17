"use client";

import React, { useEffect, useRef } from "react";

interface TextareaProps {
  label?: string;
  placeholder?: string;
  onChange?: (value: string) => void;
  className?: string;
  disabled?: boolean;
  value?: string;
  name?: string;
  autoFocus?: boolean;
  minRows?: number;
  maxRows?: number;
}

const CustomTextarea: React.FC<TextareaProps> = ({
  label,
  placeholder,
  onChange,
  className,
  disabled,
  value = "",
  name,
  autoFocus = false,
  minRows = 3,
  maxRows = 10,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = () => {
    const textarea = textareaRef.current;
    if (!textarea) return;

    // Reset height to calculate the right one
    textarea.style.height = "auto";

    // Calculate new height
    const lineHeight = parseInt(getComputedStyle(textarea).lineHeight) || 20;
    const paddingTop = parseInt(getComputedStyle(textarea).paddingTop) || 0;
    const paddingBottom = parseInt(getComputedStyle(textarea).paddingBottom) || 0;

    const minHeight = lineHeight * minRows + paddingTop + paddingBottom;
    const maxHeight = lineHeight * maxRows + paddingTop + paddingBottom;

    const newHeight = Math.min(Math.max(textarea.scrollHeight, minHeight), maxHeight);
    textarea.style.height = `${newHeight + 2}px`;
  };

  // Adjust height on value change
  useEffect(() => {
    adjustHeight();
  }, [value]);

  return (
    <div className="w-full">
      {label && (
        <label className="block font-poppins text-sm font-normal mb-2">
          {label}
        </label>
      )}
      <textarea
        ref={textareaRef}
        className={`w-full rounded-md border border-[#d0d0d0] px-3 py-2 ${className} font-poppin !text-black dark:!text-white resize-none overflow-auto focus:outline-none focus:border-secondary active:border-secondary transition-all duration-200`}
        onChange={(e) => {
          onChange && onChange(e.target.value);
          adjustHeight();
        }}
        placeholder={placeholder}
        disabled={disabled}
        value={value}
        name={name}
        autoFocus={autoFocus}
      />
    </div>
  );
};

export default CustomTextarea;
