import { useLocation } from "react-router-dom";
import Logo from "../Logo";
import Menu from "../Menu";
import style from "./header.module.css";

let showIcon = false;

export default function Header() {
  const { pathname } = useLocation();

  if (pathname === "/dashboard") {
    showIcon = true;
  } else {
    showIcon = false;
  }

  return (
    <header className={style.header}>
      <Logo animation={true} />
      {showIcon ? <Menu /> : null}
    </header>
  );
}
