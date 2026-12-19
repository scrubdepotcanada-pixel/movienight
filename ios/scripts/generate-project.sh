#!/bin/sh
# Regenerates NextMovie.xcodeproj from project.yml, then links the local
# NextMovieCore product to its package reference. XcodeGen leaves that link
# out for local packages; current Xcode then reports "Missing package product".
# Usage: XCODEGEN=/path/to/xcodegen ios/scripts/generate-project.sh
set -eu
cd "$(dirname "$0")/.."
"${XCODEGEN:-xcodegen}" generate --spec project.yml
python3 - <<'PY'
import re
path = "NextMovie.xcodeproj/project.pbxproj"
text = open(path).read()
ref = re.search(r'(\w+) /\* XCLocalSwiftPackageReference "NextMovieCore" \*/ = \{', text).group(1)
product = re.compile(r'(/\* NextMovieCore \*/ = \{\n\t+isa = XCSwiftPackageProductDependency;\n)(\t+)(productName = NextMovieCore;)')
if 'package = %s' % ref not in text:
    text, count = product.subn(r'\1\2package = %s /* XCLocalSwiftPackageReference "NextMovieCore" */;\n\2\3' % ref, text)
    assert count == 1, "NextMovieCore product dependency not found"
open(path, "w").write(text)
print("Linked NextMovieCore product to its local package reference")
PY
