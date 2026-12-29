#!/bin/sh
# Builds the engine for the browser: src/engine.wasm, the file that is in git.
#
# Nobody needs Rust for the site: only whoever changes the engine runs this. CI builds it again and
# fails when its file is another one, so the same source has to give the same bytes everywhere:
# rust-toolchain.toml names the compiler, WASM_OPT_VERSION the optimiser, and no path of this
# computer ends up in the file.
#
#   sh build.sh            # writes src/engine.wasm
#   sh build.sh /tmp/x     # writes there, to compare
set -eu
cd "$(dirname "$0")"

WASM_OPT_VERSION=120
if ! wasm-opt --version 2>/dev/null | grep -q "version $WASM_OPT_VERSION\b"; then
  echo "This needs wasm-opt $WASM_OPT_VERSION (binaryen): https://github.com/WebAssembly/binaryen/releases" >&2
  exit 1
fi

cargo_home=${CARGO_HOME:-$HOME/.cargo}
RUSTFLAGS="-C target-feature=+simd128 --remap-path-prefix=$(pwd)=/engine --remap-path-prefix=$cargo_home=/cargo" \
  cargo build --release --locked --lib --target wasm32-unknown-unknown
wasm-opt -O3 --strip-debug --strip-producers --enable-simd --enable-bulk-memory \
  --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals --enable-multivalue --enable-reference-types \
  target/wasm32-unknown-unknown/release/chip_pusher.wasm -o "${1:-../src/engine.wasm}"
ls -l "${1:-../src/engine.wasm}"
