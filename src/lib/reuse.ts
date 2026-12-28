/** Carries a request from a draft back to the start page without putting private text in the address bar. */
let held = "";
export const holdForReuse = (text: string) => { held = text; };
export const takeReused = () => { const t = held; held = ""; return t; };
