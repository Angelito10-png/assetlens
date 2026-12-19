/** The app's name, shown in the top bar. */
export const BRAND = "Zygos";
/** Its mark: a balance scale (zygos, ζυγός), weighing risk against return. */
export const MARK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" class="brand-mark"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3.5v16M7.5 20.5h9M3.5 7h17M3.5 7 1.5 13M3.5 7l2 6M20.5 7l-2 6M20.5 7l2 6"/></g><path class="brand-wedge" d="M1 13h5a2.5 2.5 0 0 1-5 0zM18 13h5a2.5 2.5 0 0 1-5 0z"/><circle cx="12" cy="3.5" r="1.6" class="brand-wedge"/></svg>';

/**
 * Account settings. The deploy job fills these from the repository variables
 * SUPABASE_URL and SUPABASE_ANON_KEY (the anon / publishable key is meant for browsers:
 * row-level security in the database decides what each signed-in user can read and write).
 * Left as placeholders, the site works without accounts and keeps data in the browser.
 */
export const SUPABASE_URL = "https://mufagcxkiasrhkqhhtwg.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_4w2ImxWbaGB4xZ_pfDXLXg_xru8zeSc";
export const accountsEnabled = () => /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20 && !SUPABASE_ANON_KEY.startsWith("__");
