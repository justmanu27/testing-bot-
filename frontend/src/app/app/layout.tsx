import React from "react";
import Sidenav from "../components/sidenav";

function Layout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative w-full h-full overflow-hidden">
      <main className="w-full h-full bg-[#fdfcfa] dark:bg-[#2a2d30] flex flex-row">
        <Sidenav />
        <div className="flex-1 sm:px-6 lg:px-7">
          {children}
        </div>
      </main>
    </div>
  );
}

export default Layout;
