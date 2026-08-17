"use client";
import React from "react";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { NavigationItem, ServiceItem } from "../../../utils/typesInterface";
import { useRouter } from "next/navigation";
import {
  Layers,
  BarChartBig,
  BookText,
  MessageCircleHeart,
  FileBarChart2,
  ListTree,
  LayoutDashboard,
  View,
  CreditCard,
  PanelLeftOpen,
  PanelLeftClose,
} from "lucide-react";
import Image from "next/image";
import { useTheme } from "next-themes";
import { ThemeSwitcher } from "../../../themeSwitcher";

const ICON_SIZE = 18;

const navigation: NavigationItem[] = [
  {
    name: "Dashboard",
    href: "/app/dashboard",
    icon: <View size={ICON_SIZE} />,
    current: true,
    isDisabled: false,
  },
  {
    name: "Tests",
    href: "/app/tests",
    icon: <Layers size={ICON_SIZE} />,
    current: false,
    isDisabled: false,
  },
  {
    name: "Suite Runs",
    href: "/app/suite-runs",
    icon: <ListTree size={ICON_SIZE} />,
    current: false,
    isDisabled: false,

  },
  {
    name: "Analytics",
    href: "/app/analytics",
    icon: <BarChartBig size={ICON_SIZE} />,
    current: false,
    isDisabled: false,
  },
  {
    name: "Reports",
    href: "/app/reports",
    icon: <FileBarChart2 size={ICON_SIZE} />,
    current: false,
    isDisabled: false,
  },
  {
    name: "Usage",
    href: "/app/usage",
    icon: <LayoutDashboard size={ICON_SIZE} />,
    current: false,
    isDisabled: false,
  },
];


function classNames(...classes: string[]) {
  return classes.filter(Boolean).join(" ");
}

const Sidenav = () => {
  const router = useRouter();
  const pathname = usePathname();
  const [active, setActive] = useState(pathname);
  const [isCollapsed, setIsCollapsed] = useState(false);

  React.useEffect(() => {
    const stored = localStorage.getItem('sidenavCollapsed');
    if (stored !== null) {
      setIsCollapsed(JSON.parse(stored));
    }
  }, []);

  React.useEffect(() => {
    localStorage.setItem('sidenavCollapsed', JSON.stringify(isCollapsed));
  }, [isCollapsed]);

  const handleNavigationClick = (item: NavigationItem) => {
    setActive(item.href);
    router.push(item.href);
  };

  return (
    <>
      <div className={`fixed h-screen flex flex-col gap-y-5 bg-white dark:bg-[#212427] border-r border-[#f0f0f0] dark:border-[#434447] transition-all duration-300 ${isCollapsed ? 'w-16' : 'w-64'} px-3 z-10`}>
        <div className="flex h-16 shrink-0 items-center justify-between ml-2">
          <div className="flex items-center">
            <div
              className={`transition-all duration-300 overflow-hidden ${isCollapsed ? 'w-8' : 'w-[126px]'}`}
            >
              <Image
                width={126}
                height={28}
                className="max-w-none h-8"
                src="/assets/Logo.svg"
                alt="bottest.ai logo"
              />
            </div>
          </div>
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className={`
              p-2 hover:bg-lightgray dark:hover:bg-[#2e3135] transition-all duration-200 text-black bg-white rounded-md
              dark:text-white dark:bg-black
              ${isCollapsed ? "-translate-x-9 translate-y-10" : ""}
            `}
          >
            {isCollapsed ? <PanelLeftOpen size={ICON_SIZE} /> : <PanelLeftClose size={ICON_SIZE} />}
          </button>
        </div>
        <nav className="h-full ml-1 mt-2">
          <div className="flex flex-col h-full justify-between">
            <div className="">
              <ul role="list" className="space-y-1">
                {navigation.map((item, i) => (
                  <button
                    disabled={item?.isDisabled}
                    key={i}
                    onClick={() => handleNavigationClick(item)}
                    className={classNames(
                      item?.href === active
                        ? "text-secondary bg-primary font-normal dark:bg-secondary dark:text-white"
                        : item?.isDisabled
                          ? "text-[#b6b8b7] hover:bg-lightgray"
                          : "text-black hover:text-black hover:bg-lightgray dark:hover:bg-[#2e3135] dark:text-white",
                      "group flex items-center gap-x-3 rounded-md p-2 text-sm w-full font-poppin transition-all duration-200"
                    )}
                    type="button"
                  >
                    <div className="">
                      {item?.icon}
                    </div>
                    <span className={`overflow-hidden whitespace-nowrap ${isCollapsed ? 'opacity-0' : 'opacity-100'}`}>
                      {item.name}
                    </span>
                  </button>
                ))}
              </ul>
            </div>
          </div>
        </nav>
      </div>
      <div className={`shrink-0 transition-all duration-300 ${isCollapsed ? 'w-16' : 'w-64'}`} />
    </>
  );
};

export default Sidenav;
