import React from "react";
import { Timer } from "lucide-react";

interface ElapsedTimeProps {
  time: number;
}

const ElapsedTime: React.FC<ElapsedTimeProps> = ({ time }) => {
  return (
    <div className="border rounded-lg border-[#d0d0d0] p-3 flex items-center gap-2 bg-[#d0d0d0]/10">
      <Timer className="w-4 h-4 dark:text-white" />
      <p className="text-sm">
        Average response time across all messages: {time.toFixed(2)} seconds
      </p>
    </div>
  );
};

export default ElapsedTime;