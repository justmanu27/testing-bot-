import { createRoot } from "react-dom/client";

import App from "./App";

const container = document.querySelector("#root");
const root = createRoot(container!);

const theme = window.matchMedia("(prefers-color-scheme: dark)").matches
  ? "dark"
  : "light";

document.body.toggleAttribute("dark", theme === "dark");

root.render(<App />);
