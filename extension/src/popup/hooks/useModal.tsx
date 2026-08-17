import { useState } from "react";

/**
 * Utility for open and close modals (used by the 'Show Tips' feature).
 */
export default function useModal() {
  const [showModal, setShowModal] = useState(false);

  return {
    showModal,
    openModal: () => setShowModal(true),
    closeModal: () => setShowModal(false),
  };
}
