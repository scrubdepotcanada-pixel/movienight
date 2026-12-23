#!/bin/bash
set -euo pipefail
app="$RUNNER_TEMP/DerivedData/Build/Products/Debug-iphonesimulator/NextMovie.app"
mkdir -p shots
xcrun simctl list runtimes
xcrun simctl list devicetypes | grep iPhone
for model in iPhone-17-Pro-Max iPhone-14-Plus; do
  udid=$(xcrun simctl create "Screenshots-$model" "com.apple.CoreSimulator.SimDeviceType.$model")
  xcrun simctl boot "$udid"
  xcrun simctl bootstatus "$udid" -b
  xcrun simctl install "$udid" "$app"
  xcrun simctl status_bar "$udid" override --time 9:41 --batteryState charged --batteryLevel 100
  for screen in welcome signin; do
    flag=NO
    if [[ "$screen" == signin ]]; then flag=YES; fi
    xcrun simctl launch --terminate-running-process "$udid" app.nextmovie -hasSeenWelcome "$flag"
    sleep 6
    xcrun simctl io "$udid" screenshot "shots/$model-$screen.png"
    sips -g pixelWidth -g pixelHeight "shots/$model-$screen.png"
  done
  xcrun simctl shutdown "$udid"
done
