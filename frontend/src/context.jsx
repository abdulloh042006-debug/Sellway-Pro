import { createContext } from "react";

export const UIContext = createContext({
  period: "30 kun",
  setPeriod: () => {},
  notify: () => {},
  dark: false
});
