"""Tap the first on-screen element whose text or description contains the given words (adb + uiautomator)."""
import re, subprocess, sys, time, xml.etree.ElementTree as ET

def tap(words: str, timeout: float = 30) -> bool:
    end = time.time() + timeout
    while time.time() < end:
        subprocess.run(["adb", "shell", "uiautomator", "dump", "/sdcard/ui.xml"], capture_output=True)
        xml = subprocess.run(["adb", "shell", "cat", "/sdcard/ui.xml"], capture_output=True, text=True).stdout
        try:
            root = ET.fromstring(xml[xml.find("<"):]) if "<" in xml else None
        except ET.ParseError:
            root = None
        for node in (root.iter("node") if root is not None else []):
            label = (node.get("text") or "") + " " + (node.get("content-desc") or "")
            if words.lower() in label.lower():
                x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds", "")))
                subprocess.run(["adb", "shell", "input", "tap", str((x1 + x2) // 2), str((y1 + y2) // 2)])
                print(f"tapped '{words}'")
                return True
        time.sleep(2)
    print(f"not found: '{words}'")
    return False

if __name__ == "__main__":
    sys.exit(0 if tap(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 30) else 1)
