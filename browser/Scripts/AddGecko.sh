#!/bin/sh

set -eu

GECKO_DIST_BIN="${GECKO_DIST}/bin"
APP_BUNDLE="${TARGET_BUILD_DIR}/${WRAPPER_NAME}"
FRAMEWORKS_DIR="${APP_BUNDLE}/Frameworks"
GECKOVIEW_FW="${FRAMEWORKS_DIR}/GeckoView.framework"
GECKOVIEW_FW_FRAMEWORKS="${GECKOVIEW_FW}/Frameworks"

SIGN_IDENTITY="${EXPANDED_CODE_SIGN_IDENTITY:-${EXPANDED_CODE_SIGN_IDENTITY_NAME:--}}"
DEFAULT_THEME_SRC="${SRCROOT}/../engine/firefox/toolkit/mozapps/extensions/default-theme"

mkdir -p "${FRAMEWORKS_DIR}"
mkdir -p "${GECKOVIEW_FW_FRAMEWORKS}"

# copy dylibs and XUL, then sign
cp -fL "${GECKO_DIST_BIN}/"*.dylib "${FRAMEWORKS_DIR}/"
cp -fL "${GECKO_DIST_BIN}/XUL" "${FRAMEWORKS_DIR}/XUL"

for file in "${FRAMEWORKS_DIR}/XUL" "${FRAMEWORKS_DIR}/"*.dylib; do
	if [ -f "${file}" ]; then
		codesign --force --sign "${SIGN_IDENTITY}" --preserve-metadata=identifier,entitlements "${file}"
	fi
done

# Copy runtime data, excluding link inputs, tests, and host/build utilities that
# GeckoView never executes on iOS. Keeping these tools would add attack surface
# and make the ChatGPT wrapper look like a general development browser bundle.
rsync -prtlL --delete \
	--exclude "XUL" \
	--exclude "*.dylib" \
	--exclude "Test*" \
	--exclude "test_*" \
	--exclude "*_unittest" \
	--exclude "certutil" \
	--exclude "pk12util" \
	--exclude "xpcshell" \
	--exclude "nsinstall" \
	--exclude "gmp-fake/" \
	--exclude "gmp-fakeopenh264/" \
	--exclude "dependentlibs.list.gtest" \
	--exclude ".lldbinit" \
	--exclude ".purgecaches" \
	"${GECKO_DIST_BIN}/" "${GECKOVIEW_FW_FRAMEWORKS}"

# Gecko's dist directory also contains two runtime executables. Xcode only
# signs the framework binary itself, so sign these explicitly before sealing
# the framework bundle. Unsigned nested Mach-O files can be rejected by iOS
# before Gecko ever gets a chance to launch them.
for file in \
	"${GECKOVIEW_FW_FRAMEWORKS}/pingsender" \
	"${GECKOVIEW_FW_FRAMEWORKS}/plugin-container"; do
	if [ -f "${file}" ]; then
		codesign --force --sign "${SIGN_IDENTITY}" "${file}"
	fi
done

# default theme missing error fix
mkdir -p "${GECKOVIEW_FW_FRAMEWORKS}/default-theme"
cp -RfL "${DEFAULT_THEME_SRC}/" "${GECKOVIEW_FW_FRAMEWORKS}/default-theme/"
printf "\nresource default-theme file:default-theme/\n" >> "${GECKOVIEW_FW_FRAMEWORKS}/chrome.manifest"

# diagnostic built-in webextension for capturing page media/WebRTC telemetry.
# The engine only accepts resource://android/... built-in locations, and
# nothing else registers the android substitution on iOS, so register it
# here pointing at the android folder inside the GRE directory.
# resource://android/diag/ failed the engine folder check on device even
# with files and registration present, so also place the extension at the
# standard Android location (assets/web_extensions/diag) and at the
# android root; the app tries each location and records the result.
MUSE_DIAG_SRC="${SRCROOT}/Scripts/MuseDiag"
if [ -d "${MUSE_DIAG_SRC}" ]; then
	mkdir -p "${GECKOVIEW_FW_FRAMEWORKS}/android/diag"
	mkdir -p "${GECKOVIEW_FW_FRAMEWORKS}/android/assets/web_extensions/diag"
	cp -RfL "${MUSE_DIAG_SRC}/" "${GECKOVIEW_FW_FRAMEWORKS}/android/diag/"
	cp -RfL "${MUSE_DIAG_SRC}/" "${GECKOVIEW_FW_FRAMEWORKS}/android/assets/web_extensions/diag/"
	cp -fL "${MUSE_DIAG_SRC}/manifest.json" "${GECKOVIEW_FW_FRAMEWORKS}/android/manifest.json"
	cp -fL "${MUSE_DIAG_SRC}/diag.js" "${GECKOVIEW_FW_FRAMEWORKS}/android/diag.js"
	printf "\nresource android file:android/\n" >> "${GECKOVIEW_FW_FRAMEWORKS}/chrome.manifest"
	ls -la "${GECKOVIEW_FW_FRAMEWORKS}/android" "${GECKOVIEW_FW_FRAMEWORKS}/android/assets/web_extensions/diag"
	echo "chrome.manifest tail:"
	tail -5 "${GECKOVIEW_FW_FRAMEWORKS}/chrome.manifest"
	# No omni.ja in this build: GRE resources are loose files, so relax
	# the validateBuiltInLocation folder check in place. On iOS the
	# android URI fileName is never empty (even for resource://android/),
	# so the check rejects every built-in location. Fail the build if
	# the module or the exact check text is not found, rather than
	# silently shipping an unpatched package.
	echo "diag validate patch:"
	ls "${GECKOVIEW_FW_FRAMEWORKS}" | head -30
	WE_FILE="$(find "${GECKOVIEW_FW_FRAMEWORKS}" -name 'GeckoViewWebExtension.sys.mjs' | head -1)"
	echo "webextension module: ${WE_FILE}"
	if [ -z "${WE_FILE}" ]; then
		echo "ERROR: GeckoViewWebExtension.sys.mjs not found"
		exit 1
	fi
	python3 - "${WE_FILE}" <<'PYEOF'
import sys
path = sys.argv[1]
text = open(path, encoding="utf-8").read()
old = 'uri.fileName !== ""'
count = text.count(old)
print(f"fileName check occurrences: {count}")
if count != 1:
    sys.exit(1)
text = text.replace(old, "false")
open(path, "w", encoding="utf-8").write(text)
print("validateBuiltInLocation folder check relaxed")
# Marker in the scheme error text: the app probes a non-android
# location first, so the report proves whether this patched
# module is the one actually loaded on device.
old2 = "Only resource://android/... URIs are allowed."
count2 = text.count(old2)
print(f"scheme error occurrences: {count2}")
if count2 != 1:
    sys.exit(1)
text = open(path, encoding="utf-8").read()
text = text.replace(old2, old2 + " [r6]")
open(path, "w", encoding="utf-8").write(text)
print("scheme error marker added")
PYEOF
	# The engine BuildID is unchanged across app-only rounds, so the
	# profile startup cache may keep serving the unpatched module.
	# Bump BuildID to force cache invalidation on update.
	for INI in platform.ini application.ini; do
		INI_PATH="${GECKOVIEW_FW_FRAMEWORKS}/${INI}"
		if [ -f "${INI_PATH}" ]; then
			echo "${INI} BuildID before:"
			grep -i "buildid" "${INI_PATH}" || true
			python3 - "${INI_PATH}" <<'PYEOF'
import re, sys
path = sys.argv[1]
text = open(path, encoding="utf-8").read()
text, n = re.subn(r"(?im)^BuildID=.*$", "BuildID=20261213140006", text)
print(f"BuildID lines replaced: {n}")
open(path, "w", encoding="utf-8").write(text)
PYEOF
			echo "${INI} BuildID after:"
			grep -i "buildid" "${INI_PATH}" || true
		fi
	done
	WE_JSC="${WE_FILE%.mjs}.jsc"
	if [ -f "${WE_JSC}" ]; then
		rm -f "${WE_JSC}"
		echo "removed bytecode ${WE_JSC}"
	fi
	find "${GECKOVIEW_FW_FRAMEWORKS}" -name 'GeckoViewWebExtension*' -print
fi

# sign the GeckoView.framework
codesign --force --sign "${SIGN_IDENTITY}" "${GECKOVIEW_FW}"
