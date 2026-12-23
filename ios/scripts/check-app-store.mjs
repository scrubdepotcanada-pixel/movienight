// Read-only check before spending time on an archive. Never log a token, key,
// Apple response body or exception containing the signed request.
import { sign } from "node:crypto";

const { ASC_KEY_ID, ASC_PRIVATE_KEY, ASC_ISSUER_ID } = process.env;
const encode = value => Buffer.from(JSON.stringify(value)).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const header = encode({ alg: "ES256", kid: ASC_KEY_ID, typ: "JWT" });
const claims = encode({ iss: ASC_ISSUER_ID, iat: now, exp: now + 300, aud: "appstoreconnect-v1" });
const input = header + "." + claims;
try {
  const signature = sign("sha256", Buffer.from(input), {
    key: ASC_PRIVATE_KEY, dsaEncoding: "ieee-p1363"
  }).toString("base64url");
  const response = await fetch("https://api.appstoreconnect.apple.com/v1/apps/6849292557?fields%5Bapps%5D=bundleId", {
    headers: { Authorization: "Bearer " + input + "." + signature },
    redirect: "error", signal: AbortSignal.timeout(20000)
  });
  if (!response.ok) {
    console.error("::error::App Store Connect lookup failed with HTTP " + response.status);
    process.exitCode = 1;
  } else if ((await response.json()).data?.attributes?.bundleId !== "app.nextmovie") {
    console.error("::error::App Store Connect bundle mismatch");
    process.exitCode = 1;
  } else {
    console.log("Apple verified Next Movie app access and bundle ID");
  }
} catch {
  console.error("::error::Could not sign or complete App Store Connect lookup");
  process.exitCode = 1;
}
