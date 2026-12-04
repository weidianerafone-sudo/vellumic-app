// Shared by the server layout and the client theme code (no "use client" here,
// so the server can read these as plain strings).

export const THEME_STORAGE_KEY = "vellumic-theme";

/**
 * Tiny script placed in <head> so the saved theme is applied before the page
 * paints (prevents a flash of the wrong colours).
 */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem("${THEME_STORAGE_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
