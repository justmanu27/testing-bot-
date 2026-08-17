import { createContext } from "react";

import useModal from "../hooks/useModal";

export const modalContext = createContext({
  showModal: false,
  openModal: () => {},
  closeModal: () => {},
});

/**
 * Provides variables and functions for modals (used by the 'Show Tips' feature).
 */
export default function ModalProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { showModal, closeModal, openModal } = useModal();

  return (
    <modalContext.Provider
      value={{
        showModal,
        closeModal,
        openModal,
      }}
    >
      {children}
    </modalContext.Provider>
  );
}
