/** The app's name, shown in the top bar. */
export const BRAND = "Zygos";
/** Its mark: a balance scale (zygos, ζυγός), weighing risk against return. */
export const MARK_SVG = '<svg viewBox="0 0 64 64" aria-hidden="true" class="brand-mark"><rect x="2" y="2" width="60" height="60" rx="6" class="brand-tile"/><g fill="none" class="brand-lines" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M32 14v32M23 48h18M12 20h40"/><path d="M12 20 7.5 33M12 20l4.5 13M52 20l-4.5 13M52 20l4.5 13" stroke-width="1.6"/></g><path class="brand-wedge" d="M6 33h12a6 6 0 0 1-12 0zM46 33h12a6 6 0 0 1-12 0z"/><circle cx="32" cy="13" r="3" class="brand-wedge"/></svg>';

/**
 * Account settings. The deploy job fills these from the repository variables
 * SUPABASE_URL and SUPABASE_ANON_KEY (the anon / publishable key is meant for browsers:
 * row-level security in the database decides what each signed-in user can read and write).
 * Left as placeholders, the site works without accounts and keeps data in the browser.
 */
export const SUPABASE_URL = "__SUPABASE_URL__";
export const SUPABASE_ANON_KEY = "__SUPABASE_ANON_KEY__";
export const accountsEnabled = () => /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20 && !SUPABASE_ANON_KEY.startsWith("__");
