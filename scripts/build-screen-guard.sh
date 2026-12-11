#!/bin/sh
set -eu
mkdir -p dist/helpers
xcrun swiftc -O native/ScreenGuard.swift -o dist/helpers/screen-guard
