/** What every form action returns. `at` changes on every run so the UI reacts even to repeats. */
export interface ActionState {
  ok?: boolean;
  message?: string;
  error?: string;
  /** Navigate here after success (the sheet closes first). */
  goTo?: string;
  /** Use a full page load (moving between layouts, e.g. setup into the app). */
  hard?: boolean;
  at?: number;
}

export const done = (message?: string, goTo?: string, hard = false): ActionState => ({ ok: true, message, goTo, hard, at: Date.now() });
export const failed = (error: string): ActionState => ({ ok: false, error, at: Date.now() });
