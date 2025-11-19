#!/bin/bash
# This build hook ensures bcrypt and other native modules are properly rebuilt

# Set build environment variables to help with native module compilation
export BCRYPT_FORCE_REBUILD=true

# Build the app normally
npm rebuild bcrypt --build-from-source