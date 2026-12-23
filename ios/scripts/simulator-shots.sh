#!/bin/bash
set -euo pipefail
app="$RUNNER_TEMP/DerivedData/Build/Products/Debug-iphonesimulator/NextMovie.app"
mkdir -p shots
xcrun simctl list runtimes
xcrun simctl list devices available
# Try an existing simulator first. Bound boot and launch times so a stalled
# SpringBoard cannot prevent the other display size from being captured.
cat > "$RUNNER_TEMP/screens.py" <<'PY'
import subprocess as sp, json, time, sys, re
def sim(*args, timeout=45):
    return sp.check_output(['xcrun','simctl',*args], timeout=timeout, text=True).strip()
pool=json.loads(sim('list','devices','available','-j'))['devices']
for model in ['iPhone 16 Pro Max','iPhone 14 Plus']:
    typ='com.apple.CoreSimulator.SimDeviceType.'+model.replace(' ','-')
    udid=None
    try:
        udid=next((d['udid'] for arr in pool.values() for d in arr if d['deviceTypeIdentifier']==typ),None)
        if not udid: udid=sim('create',model,typ)
        print('Booting',model,flush=True)
        sim('bootstatus',udid,'-b',timeout=200)
        sim('install',udid,sys.argv[1])
        for screen,flag in [('welcome','NO'),('signin','YES')]:
            sim('launch','--terminate-running-process',udid,'app.nextmovie','-hasSeenWelcome',flag)
            time.sleep(9)
            out='shots/'+model.replace(' ','-')+'-'+screen+'.png'
            sim('io',udid,'screenshot',out)
            sp.run(['sips','-g','pixelWidth','-g','pixelHeight',out],check=True)
    except (sp.SubprocessError,KeyError) as e:
        print('Simulator unavailable',model,e,flush=True)
    finally:
        if udid:
            try: sim('shutdown',udid,timeout=15)
            except sp.SubprocessError: pass
PY
python3 "$RUNNER_TEMP/screens.py" "$app"
test "$(find shots -name '*.png' |wc -l)" -eq 4
