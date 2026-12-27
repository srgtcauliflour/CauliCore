#!/usr/bin/env bash
set -eu
share=$1
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
python3 - "$dir/in.bin" <<'PY'
import sys
with open(sys.argv[1],"wb") as f:
    for i in range(5):
        f.write(bytes((j+i)%256 for j in range(256))*4096)
    f.write(b"tail")
PY
"$share" pack "$dir/in.bin" "$dir/default"
test "$(head -c4 "$dir/default")" = TM2.
"$share" pack "$dir/in.bin" "$dir/code" --tc2
test "$(head -c4 "$dir/code")" = TC2.
if "$share" restore "$dir/code" "$dir/out" --max 5242883; then exit 1; fi
test ! -e "$dir/out"
"$share" restore "$dir/code" "$dir/out" --max 5242884
cmp "$dir/in.bin" "$dir/out"
if "$share" restore "$dir/code" "$dir/out" --max 5242884; then exit 1; fi
cmp "$dir/in.bin" "$dir/out"
printf 'X' >> "$dir/code"
if "$share" restore "$dir/code" "$dir/bad" --max 5242884; then exit 1; fi
test ! -e "$dir/bad"
