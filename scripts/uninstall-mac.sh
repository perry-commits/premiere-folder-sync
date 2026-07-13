#!/usr/bin/env bash
set -euo pipefail

EXT_NAME="com.hxmstudios.premierefoldersync"
DEST_DIR="$HOME/Library/Application Support/Adobe/CEP/extensions/$EXT_NAME"

if [ -e "$DEST_DIR" ] || [ -L "$DEST_DIR" ]; then
    rm -rf "$DEST_DIR"
    echo "Removed $DEST_DIR"
else
    echo "Nothing installed at $DEST_DIR"
fi
