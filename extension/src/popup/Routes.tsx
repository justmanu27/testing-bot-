import { RouterProvider, createMemoryRouter } from "react-router-dom";
import { RootLayout } from "./layouts/root-layout";

import Dashboard from "./screens/Dashboard";
import Index from "./screens/Index";
import LetsExplore from "./screens/LetsExplore";
import RecordComplete from "./screens/RecordComplete";
import Recording from "./screens/Recording";
import RunTest from "./screens/RunTest";
import StartRecording from "./screens/StartRecording";
import TestComplete from "./screens/TestComplete";
import TestRunning from "./screens/TestRunning";
import ToStart from "./screens/ToStart";


export default function Router() {
  const router = createMemoryRouter(
    [
      {
        element: <RootLayout />,
        children: [
          { path: "/", element: <Index /> },
          { path: "/letsExplore", element: <LetsExplore /> },
          { path: "/startRecording", element: <StartRecording /> },
          { path: "/toStart", element: <ToStart /> },
          { path: "/recording", element: <Recording /> },
          { path: "/recordComplete", element: <RecordComplete /> },
          { path: "/runTest", element: <RunTest /> },
          { path: "/testRunning", element: <TestRunning /> },
          { path: "/testComplete", element: <TestComplete /> },
          { path: "/dashboard", element: <Dashboard /> },
        ],
      },
    ],
    {
      future: {
        v7_relativeSplatPath: true,
      },
    }
  );

  return (
    <RouterProvider
      router={router}
      future={{
        v7_startTransition: true,
      }}
    />
  );
}
