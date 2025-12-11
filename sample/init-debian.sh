#!/usr/bin/env bash

# This script initializes the Debian container that will run Chrome and Puppeteer
# It must install chrome, and other necessities, like fonts.
# Additionally it creates a new user: chrome, so that Chrome does not run as root. This requires creating directories that thew new user can freely manipulate.

set -e  # Abort script at first error, when a command exits with non-zero status (except in until or while loops, if-tests, list constructs)
set -u  # Attempt to use undefined variable outputs error message, and forces an exit
set -x  # Similar to verbose mode (-v), but expands commands
set -o pipefail  # Causes a pipeline to return the exit status of the last command in the pipe that returned a non-zero return value.

# Install latest chrome dev package and fonts to support major charsets (Chinese, Japanese, Arabic, Hebrew, Thai and a few others)
# Note: this installs the necessary libs to make the bundled version of Chrome for Testing that Puppeteer
# installs, work.
apt-get update \
    && apt-get install -y wget gnupg curl ca-certificates \
    && wget -q -O - https://dl.google.com/linux/linux_signing_key.pub | gpg --dearmor -o /usr/share/keyrings/google-chrome.gpg \
    && echo "deb [arch=amd64 signed-by=/usr/share/keyrings/google-chrome.gpg] http://dl.google.com/linux/chrome/deb/ stable main" > /etc/apt/sources.list.d/google-chrome.list \
    && apt-get update \
    && apt-get install -y google-chrome-stable fonts-ipafont-gothic fonts-cantarell fonts-noto fonts-freefont-ttf libxss1 \
      --no-install-recommends \
    && rm -rf /var/lib/apt/lists/* \
    && apt-get clean

# Create the chrome user so that Google Chrome does not run
# as root in the container. This new user must have full
# permissions of our working directory
useradd -m -G audio,video chrome

# Create app directory structure
mkdir -p /app
chown -R chrome:chrome /app
