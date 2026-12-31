import type { KeyboardEvent } from "react";

// Makes a non-button element work with the keyboard as well as the mouse.
export const clickable = (action: () => void) => ({
  role: "button",
  tabIndex: 0,
  onClick: action,
  onKeyDown: (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
    e.preventDefault();
    action();
  },
});
