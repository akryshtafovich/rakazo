import { createContext } from "react";

/** True inside an open request: its card is the paper itself instead of a card of its own. */
export const PaperContext = createContext(false);
