import "./App.css";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";

import ModalProvider from "./context/modalContext";
import SelectValuesProvider from "./context/selectValuesContext";
import Router from "./Routes";

export default function App() {
  const queryClient = new QueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      <ReactQueryDevtools />
      <ModalProvider>
        <SelectValuesProvider>
          <Router />
        </SelectValuesProvider>
      </ModalProvider>
    </QueryClientProvider>
  );
}
