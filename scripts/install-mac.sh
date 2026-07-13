#!/usr/bin/env bash
# Installs the Folder Sync panel as an unsigned CEP extension for Premiere Pro
# on macOS: enables CEP debug mode (required to load unsigned extensions) and
# symlinks the extension folder into Adobe's CEP extensions directory.
set -euo pipefail

EXT_NAME="com.hxmstudios.premierefoldersync"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/extension"
DEST_ROOT="$HOME/Library/Application Support/Adobe/CEP/extensions"
DEST_DIR="$DEST_ROOT/$EXT_NAME"

echo "Enabling CEP debug mode (allows unsigned extensions to load)..."
for v in 8 9 10 11 12; do
    defaults write "com.adobe.CSXS.$v" PlayerDebugMode 1 2>/dev/null || true
done

mkdir -p "$DEST_ROOT"

if [ -e "$DEST_DIR" ] || [ -L "$DEST_DIR" ]; then
    echo "Removing existing install at $DEST_DIR"
    rm -rf "$DEST_DIR"
fi

echo "Linking $SRC_DIR -> $DEST_DIR"
ln -s "$SRC_DIR" "$DEST_DIR"

echo
echo "Done. Fully quit and reopen Premiere Pro, then open a project and go to"
echo "Window > Extensions > Folder Sync."
