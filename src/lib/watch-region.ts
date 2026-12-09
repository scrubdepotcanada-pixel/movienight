export const WATCH_REGION_COOKIE = "nextmovie_region";

// ISO 3166-1 alpha-2 codes used for regional availability queries.
const codes = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
const names = new Intl.DisplayNames(["en"], { type: "region" });
export const WATCH_REGIONS: Readonly<Record<string, string>> = Object.fromEntries(
  codes.map((code) => [code, names.of(code) || code]).sort((a, b) => a[1].localeCompare(b[1])),
);

export type WatchRegion = string;

export function parseWatchRegion(value?: string | null): WatchRegion | undefined {
  const code = value?.trim().toUpperCase();
  return code && Object.hasOwn(WATCH_REGIONS, code) ? code : undefined;
}

export function watchRegion(value?: string | null): WatchRegion {
  return parseWatchRegion(value) ?? "US";
}

export function canSelectWatchRegion(region: WatchRegion, localCountry: WatchRegion, isPremium: boolean) {
  return isPremium || region === localCountry || region === "US" || region === "CA";
}
