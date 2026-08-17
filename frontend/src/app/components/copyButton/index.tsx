import {Copy, CopyCheck} from "lucide-react";
import * as Tooltip from "@radix-ui/react-tooltip";
import { useState, useEffect } from "react";

const CopyButton = ({url, name}: {url: string, name?: string}) => {
  const [copied, setCopied] = useState(false);
  const [visible, setVisible] = useState(false);

  return (
    <Tooltip.Provider>
      <Tooltip.Root delayDuration={0} open={copied || undefined}>
        <Tooltip.Trigger asChild>
          <button 
          className={`mr-2 mb-1 text-black/50 dark:text-white/50 hover:text-black/100 dark:hover:text-white/100 active:scale-110 transition-all duration-200 focus:outline-none ${copied ? "text-black dark:text-white scale-110" : ""}`}
          onClick={() => {
              navigator.clipboard.writeText(url);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
          }}
          onMouseEnter={() => setVisible(true)}
          onMouseLeave={() => setVisible(false)}
          >
          {copied ? <CopyCheck size={16} /> : <Copy size={16} />}
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
          className={`bg-black text-white text-xs px-3 py-2 rounded-lg ${visible || copied ? "opacity-100" : "opacity-0"}`}
          sideOffset={5}
          >
          {copied ? `${name} copied to clipboard!` : `Copy ${name}`}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
};

export default CopyButton;