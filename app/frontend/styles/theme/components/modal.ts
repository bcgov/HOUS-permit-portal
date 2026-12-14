// Nav chrome is z-index 1500, above Chakra's modal token (1400), so the bar paints over dialog buttons.
// Sit above the nav and below toast (1700). Drawers stay on the modal token so the nav stays visible.
export const Modal = {
  baseStyle: {
    overlay: {
      zIndex: 1600,
    },
    dialogContainer: {
      zIndex: 1600,
    },
  },
}
