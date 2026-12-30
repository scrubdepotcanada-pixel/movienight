"""Tap the first on-screen element whose text or description contains the given words (adb + uiautomator)."""
import re, subprocess, sys, time, xml.etree.ElementTree as ET

def tap(words: str, timeout: float = 30, index: int = 0) -> bool:
    end = time.time() + timeout
    while time.time() < end:
        subprocess.run(["adb", "shell", "uiautomator", "dump", "/sdcard/ui.xml"], capture_output=True)
        xml = subprocess.run(["adb", "shell", "cat", "/sdcard/ui.xml"], capture_output=True, text=True).stdout
        try:
            root = ET.fromstring(xml[xml.find("<"):]) if "<" in xml else None
        except ET.ParseError:
            root = None
        matches = [n for n in (root.iter("node") if root is not None else [])
                   if words.lower() in ((n.get("text") or "") + " " + (n.get("content-desc") or "")).lower()
                   or (n.get("resource-id") or "") == words]
        for node in matches[index:index + 1]:
            if True:
                x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds", "")))
                subprocess.run(["adb", "shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2)])
                print(f"tapped '{words}'")
                return True
        time.sleep(2)
    print(f"not found: '{words}'")
    return False

if __name__ == "__main__":
    sys.exit(0 if tap(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 30,
                      int(sys.argv[3]) if len(sys.argv) > 3 else 0) else 1)
