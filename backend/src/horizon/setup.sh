#!/bin/sh
# Prepares the game files into /output. The sign-in lives in this container and goes with it.
set -e

horizon-launcher account sign-in
horizon-launcher prepare --download

prepared=$(find "$HOME/.local/share/horizon-launcher/versions" -type d -path "*/.local/horizon-client/$MC_VERSION")
rm -rf "/output/$MC_VERSION.partial"
cp -r "$prepared" "/output/$MC_VERSION.partial"
mv -T "/output/$MC_VERSION.partial" "/output/$MC_VERSION"
