import fs from 'node:fs';
import { chromium } from 'playwright-core';

function browserExecutablePath() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.CHROMIUM_PATH,
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '',
    process.platform === 'win32' ? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' : '',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate));
}

export async function launchBrowser(options = {}) {
  const executablePath = browserExecutablePath();
  if (!executablePath) {
    throw new Error('A local Chromium, Chrome, or Edge browser is required. Set CHROME_PATH to its executable.');
  }
  return chromium.launch({
    ...options,
    executablePath,
    headless: options.headless ?? true
  });
}
