/**
 * Bot sign-ups seen so far use auto-made Gmail accounts like "candidabryson.92686@gmail.com":
 * a run of letters (first + last name), a dot, then exactly five digits. Real people rarely look like this,
 * and a match is never locked out: it only skips the sign-up alert, isn't counted, and can't start a free trial.
 */
const BOT_PATTERN = /^[a-z]{6,30}\.\d{5}@gmail\.com$/;

export function isLikelyBotEmail(email: string | null | undefined): boolean {
  return Boolean(email && BOT_PATTERN.test(email.trim().toLowerCase()));
}
