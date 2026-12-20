/** Signing in as admin, on every copy (decision 37). */
export const ADMIN_SIGN_IN_CONFIG = {
  /**
   * PBKDF2 rounds for the GitHub Pages copy's password hash, which its build keeps and the browser
   * checks: enough to make guessing slow, few enough to sign in in about a second on a phone.
   */
  pagesHashIterations: 600_000,
  /** Random bytes of salt for that hash, drawn afresh at each build. */
  pagesSaltBytes: 16,
  /** Where the Pages copy keeps its sign-in in the browser, until "Sign out". */
  pagesStorageKey: 'game002.admin',
};
