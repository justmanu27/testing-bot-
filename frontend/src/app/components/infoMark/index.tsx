import * as Tooltip from "@radix-ui/react-tooltip";
import { CircleHelp } from "lucide-react";



export default function InfoMark({ info }: { info: string }) {
  return (
    <Tooltip.Provider skipDelayDuration={0}>
      <Tooltip.Root delayDuration={0}>
        <Tooltip.Trigger asChild>
          <CircleHelp size={14} className="cursor-pointer opacity-60 hover:opacity-100 duration-100 transition-all" />
        </Tooltip.Trigger>
        <Tooltip.Content className="TooltipContent text-xs text-center max-w-[350px] font-normal bg-black text-white" side="top" sideOffset={5}>
          {info}
        </Tooltip.Content>
      </Tooltip.Root>
    </Tooltip.Provider>
  )
}