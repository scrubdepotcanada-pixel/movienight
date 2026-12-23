"""Write only the public iOS client identifier, never a client secret."""
import json
import os
import plistlib
import re
from pathlib import Path

def extract(raw):
    raw = raw.strip().lstrip("\ufeff")
    if raw.startswith("{"):
        config = json.loads(raw)
        if "web" in config:
            raise ValueError("Web client supplied. Choose an iOS OAuth client.")
        ios = config.get("installed", config)
        if ios.get("bundle_id", "app.nextmovie") != "app.nextmovie":
            raise ValueError("Google bundle mismatch")
        raw = ios.get("client_id", "")
    elif raw.startswith("<"):
        config = plistlib.loads(raw.encode())
        if config.get("BUNDLE_ID", "app.nextmovie") != "app.nextmovie":
            raise ValueError("Google bundle mismatch")
        raw = config.get("CLIENT_ID", "")
    raw = re.sub(r"^GOOGLE_(IOS|REVERSED)_CLIENT_ID\s*=\s*", "", raw)
    raw = re.sub(r"\s+", "", raw.strip("\"'"))
    prefix = "com.googleusercontent.apps."
    suffix = ".apps.googleusercontent.com"
    if raw.startswith(prefix):
        raw = raw[len(prefix):] + suffix
    if not raw.endswith(suffix):
        raise ValueError("Missing Google client ID suffix. Copy the full iOS Client ID.")
    stem = raw[:-len(suffix)]
    if not re.fullmatch(r"[0-9]+(?:-[A-Za-z0-9_-]+)?", stem):
        raise ValueError("Invalid Google client ID prefix. Copy the iOS Client ID only.")
    return raw, prefix + stem

if __name__ == "__main__":
    try:
        client, reverse = extract(os.environ["GOOGLE_IOS_CLIENT_ID"])
    except (json.JSONDecodeError, TypeError, AttributeError, KeyError, plistlib.InvalidFileException):
        raise SystemExit("::error::Invalid Google configuration file")
    except ValueError as error:
        raise SystemExit("::error::" + str(error))
    except Exception:
        raise SystemExit("::error::Invalid Google configuration")
    Path("ios/Config/Secrets.xcconfig").write_text(
        f"GOOGLE_IOS_CLIENT_ID = {client}\nGOOGLE_REVERSED_CLIENT_ID = {reverse}\n"
    )
