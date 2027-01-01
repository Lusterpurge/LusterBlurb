#!/usr/bin/env bash
set -euo pipefail

# BookSmith macOS clean install & launch helper (bash-safe).
# Works around macOS Gatekeeper / syspolicyd _dyld_start hangs on ad-hoc-signed builds by:
#   1. Clearing quarantine flags on the downloaded .dmg
#   2. Copying BookSmith.app to a brand-new temp directory (fresh inode)
#   3. Stripping extended attributes (xattr -cr) and ad-hoc re-signing (fresh CDHash)
#   4. Verifying the signature and replacing /Applications/BookSmith.app
#
# Prerequisite on macOS 15+:
#   System Settings -> Privacy & Security -> App Management -> enable Terminal.

APP_NAME="BookSmith"
DEST_APP="/Applications/${APP_NAME}.app"
DMG_PATH="${1:-}"

if [ -z "$DMG_PATH" ]; then
  DMG_PATH="$(ls -t "$HOME"/Downloads/"${APP_NAME}"-*-arm64.dmg 2>/dev/null | head -n 1 || true)"
fi

if [ -z "$DMG_PATH" ] || [ ! -f "$DMG_PATH" ]; then
  echo "Usage: bash scripts/mac-install.sh /path/to/${APP_NAME}-*-arm64.dmg"
  echo "No matching .dmg found in ~/Downloads."
  exit 1
fi

echo "==> Closing any running ${APP_NAME} processes..."
pkill -9 "$APP_NAME" 2>/dev/null || true

echo "==> Removing quarantine metadata from DMG: $DMG_PATH"
xattr -cr "$DMG_PATH" 2>/dev/null || sudo xattr -cr "$DMG_PATH"

TMP_DIR="$(mktemp -d /tmp/booksmith-install.XXXXXX)"
MOUNT_DIR="${TMP_DIR}/mnt"
STAGE_APP="${TMP_DIR}/${APP_NAME}.app"
mkdir -p "$MOUNT_DIR"

cleanup() {
  if mount | grep -q "$MOUNT_DIR"; then
    hdiutil detach "$MOUNT_DIR" -quiet 2>/dev/null || hdiutil detach "$MOUNT_DIR" -force -quiet 2>/dev/null || true
  fi
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

echo "==> Mounting DMG..."
hdiutil attach "$DMG_PATH" -mountpoint "$MOUNT_DIR" -nobrowse -quiet

if [ ! -d "${MOUNT_DIR}/${APP_NAME}.app" ]; then
  echo "ERROR: ${APP_NAME}.app not found inside $DMG_PATH"
  exit 1
fi

echo "==> Copying ${APP_NAME}.app to fresh staging path (new inode)..."
ditto "${MOUNT_DIR}/${APP_NAME}.app" "$STAGE_APP"

echo "==> Clearing extended attributes and re-signing ad-hoc (fresh CDHash)..."
xattr -cr "$STAGE_APP"
codesign --force --deep --sign - "$STAGE_APP"
codesign --verify --deep --strict "$STAGE_APP"

echo "==> Installing to ${DEST_APP} (may prompt for sudo password)..."
if [ -d "$DEST_APP" ]; then
  sudo rm -rf "$DEST_APP"
fi
sudo mv "$STAGE_APP" "$DEST_APP"
sudo xattr -cr "$DEST_APP"

echo "==> Signature summary:"
codesign -dv --verbose=2 "$DEST_APP" 2>&1 | grep -E "Identifier=|CDHash=|CodeDirectory|TeamIdentifier=" || true

echo "==> Launching ${DEST_APP}..."
open "$DEST_APP"
echo "Done. Logs:"
echo "  ~/Library/Logs/${APP_NAME}/startup-trace.log"
echo "  ~/Library/Application Support/${APP_NAME}/logs/startup-diagnostics.log"
