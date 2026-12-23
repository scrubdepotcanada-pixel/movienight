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
  const { X509Certificate } = await import("node:crypto");
  const { writeFileSync } = await import("node:fs");
  const sha = process.env.SIGNING_SHA;
  if (!/^[A-F0-9]{40}$/.test(sha)) throw Error();

  async function api(path, data) {
    const response = await fetch("https://api.appstoreconnect.apple.com/v1/" + path, {
      headers: { Authorization: "Bearer " + input + "." + signature, "Content-Type": "application/json" },
      redirect: "error", signal: AbortSignal.timeout(30000),
      ...(data ? { method: "POST", body: JSON.stringify({ data }) } : {})
    });
    if (!response.ok) {
      console.error("::error::Apple " + (data ? "create" : "lookup") + " " + path.split("?")[0].split("/")[0] + " HTTP " + response.status);
      throw Error();
    }
    return (await response.json()).data;
  }

  const [bundle] = await api("bundleIds?filter[identifier]=app.nextmovie");
  if (bundle?.attributes.identifier !== "app.nextmovie") throw Error();
  const certs = await api("certificates?limit=200");
  const cert = certs.find(({attributes:a}) => a.certificateContent &&
    new X509Certificate(Buffer.from(a.certificateContent, "base64")).fingerprint.replaceAll(":", "") === sha);
  if (!cert) throw Error();
  const profiles = await api("bundleIds/" + bundle.id + "/profiles?limit=200");
  let profile;
  for (const p of profiles) {
    if (p.attributes.profileType !== "IOS_APP_STORE" || p.attributes.profileState !== "ACTIVE") continue;
    const linked = await api("profiles/" + p.id + "/certificates");
    if (linked.some(c => c.id === cert.id)) {
      profile = await api("profiles/" + p.id);
      break;
    }
  }
  if (!profile) {
    profile = await api("profiles", {
      type: "profiles",
      attributes: { name: "Next Movie TestFlight " + Date.now(), profileType: "IOS_APP_STORE" },
      relationships: {
        bundleId: { data: { type: "bundleIds", id: bundle.id } },
        certificates: { data: [{ type: "certificates", id: cert.id }] }
      }
    });
  }
  const { uuid, profileContent } = profile.attributes;
  if (!/^[a-f0-9-]{36}$/i.test(uuid) || !profileContent) throw Error();
  writeFileSync(process.env.PROFILE_DIR + "/" + uuid + ".mobileprovision", Buffer.from(profileContent, "base64"), {mode:0o600});
  console.log(uuid);
} catch {
  console.error("::error::Unable to provision Next Movie for App Store distribution");
  process.exitCode = 1;
}
