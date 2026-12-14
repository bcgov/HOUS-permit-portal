// Keep dialogs above the nav (1500) and below toasts (1700). Nested dialogs
// share this layer so Chakra's portal order puts the newest one on top.
export const modalLayer = {
  overlay: { zIndex: 1600 },
  dialogContainer: { zIndex: 1600 },
}

export const Modal = { baseStyle: modalLayer }
