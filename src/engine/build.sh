#!/usr/bin/env bash
# Compila il motore fisico di Meowton (Box2D 2.4.1 + meowton_engine.cpp) in WebAssembly.
# Risultato: extension/js/lib/meowton_engine.js (il .wasm è incorporato nel file: un solo file, nessun caricamento esterno).
# Requisiti: Emscripten (emcc) e git. Uso:  bash src/engine/build.sh
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
OUT="${MEOWTON_OUT:-$ROOT/extension/js/lib/meowton_engine.js}"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

echo "→ scarico Box2D 2.4.1"
git clone --quiet --depth 1 --branch v2.4.1 https://github.com/erincatto/box2d.git "$WORK/box2d"

echo "→ applico la modifica sulla tolleranza (b2_linearSlop diventa una variabile; polygonRadius la segue: 2 × linearSlop)"
COMMON="$WORK/box2d/include/box2d/b2_common.h"
sed -i.bak \
  -e 's|^#define b2_linearSlop.*|extern float meowton_linearSlop;\n#define b2_linearSlop meowton_linearSlop|' "$COMMON"
grep -q "meowton_linearSlop" "$COMMON" || { echo "ERRORE: la modifica non è stata applicata"; exit 1; }

echo "→ compilo"
emcc -O3 -DNDEBUG -std=c++17 -fno-exceptions \
  -I "$WORK/box2d/include" -I "$WORK/box2d/src" \
  $(find "$WORK/box2d/src" -name '*.cpp') "$HERE/meowton_engine.cpp" \
  -lembind \
  -s MODULARIZE=1 -s EXPORT_NAME=MeowtonEngine -s ENVIRONMENT=${MEOWTON_ENV:-web} -s SINGLE_FILE=1 \
  -s ALLOW_MEMORY_GROWTH=1 -s INITIAL_MEMORY=33554432 -s FILESYSTEM=0 -s ASSERTIONS=0 \
  -o "$OUT"

ls -l "$OUT"
echo "Fatto."
