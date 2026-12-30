/**
 * Bot sign-ups seen so far use auto-made Gmail accounts like "candidabryson.92686@gmail.com":
 * a run of letters (first + last name), a dot, then exactly five digits. Real people rarely look like this,
 * and a match is never locked out: it only skips the sign-up alert, isn't counted, and can't start a free trial.
 */
const BOT_PATTERN = /^[a-z]{6,30}\.\d{5}@gmail\.com$/;

/** Google Play's pre-launch report and Firebase Test Lab robots sign in with these addresses. */
const TEST_LAB_DOMAIN = /@cloudtestlabaccounts\.com$/;

export function isLikelyBotEmail(email: string | null | undefined): boolean {
  const value = email?.trim().toLowerCase() ?? "";
  return Boolean(value && (BOT_PATTERN.test(value) || TEST_LAB_DOMAIN.test(value)));
}
