"use client";
import { useState, useEffect } from "react";
import { useTheme } from "next-themes";
import { Around } from "@theme-toggles/react";
import "@theme-toggles/react/css/Around.css"

export const ThemeSwitcher = () => {
  const [mounted, setMounted] = useState(false);
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return null;
  }

  return (
    <div className="flex justify-center text-center mr-2">
      {/* @ts-ignore */}
      <Around
        duration={500}
        placeholder=""
        toggled={theme === "dark"}
        onToggle={() => setTheme(theme === "dark" ? "light" : "dark")}
        className="text-[20px] opacity-75"
      />
    </div>
  );
};
