import { useCallback, useEffect, useRef } from "react";

// Custom hook to handle the resizing of the textarea
const useResizableTextarea = (value: string) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = `${textarea.scrollHeight}px`;
    }
  }, []);

  useEffect(() => {
    adjustHeight();
  }, [adjustHeight]);

  return { textareaRef, adjustHeight };
}

interface ResizableTextareaProps {
  value: string;
  onChange: (e: React.ChangeEvent<HTMLTextAreaElement>) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  name: string;
}

// Resizable Textarea component
const ResizableTextarea: React.FC<ResizableTextareaProps> = ({
  value,
  onChange,
  placeholder,
  disabled,
  className,
  name
}) => {
  const { textareaRef, adjustHeight } = useResizableTextarea(value);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    adjustHeight();
    onChange(e);
  };

  return (
    <textarea
      ref={textareaRef}
      value={value}
      onChange={handleChange}
      placeholder={placeholder}
      disabled={disabled}
      className={`py-2 px-2 outline-none dark:bg-transparent w-full resize-none overflow-hidden ${className}`}
      rows={1}
      name={name}
    />
  );
};

export default ResizableTextarea;
