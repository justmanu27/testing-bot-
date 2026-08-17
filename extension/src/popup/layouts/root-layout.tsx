import { Outlet, useLocation } from "react-router-dom";

import Header from "../components/Header";
import Main from "../components/Main";

export const RootLayout = () => {
  const location = useLocation();

  console.log("location", location);
  return (
    <>
      <Header />
      <Main>
        <Outlet />
      </Main>
    </>
  );
};