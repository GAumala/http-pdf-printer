import puppeteer from "puppeteer";

let browserPromise;

const init = () => {
  browserPromise = puppeteer.launch({
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      // Memory reduction (verified)
      "--disable-gpu",
      "--disable-software-rasterizer",
      "--disable-background-timer-throttling",
      "--disable-backgrounding-occluded-windows",
      "--disable-renderer-backgrounding",
    ],
  });
};

const close = async () => {
  if (!browserPromise) {
    throw new Error("You must call init() before close()");
  }
  const browser = await browserPromise;
  browser.close();
};

const restart = async () => {
  if (!browserPromise) {
    throw new Error("You must call init() before restart()");
  }
  const browser = await browserPromise;
  console.log("Restarting browser...");
  browser.close();
  init();
};

const print = async ({ pageUrl, outputPath }) => {
  if (!browserPromise) {
    throw new Error("You must call init() before print()");
  }
  const browser = await browserPromise;

  const page = await browser.newPage();
  
  try {
    await page.goto(pageUrl, { waitUntil: "networkidle0" });
    await page.emulateMediaType("screen");

    const res = await page.pdf({
      path: outputPath,
      format: "A4",
      printBackground: true,
    });
    return { outputPath, pdf: res };
  } finally {
    await page.close();
  }
};

const healthCheck = async () => {
  if (!browserPromise) {
    throw new Error("Browser not initialized");
  }
  
  const browser = await browserPromise;
  const page = await browser.newPage();
  
  try {
    // Try to render a simple HTML page
    await page.setContent('<html><body><h1>Health Check</h1></body></html>');
    
    // If we get here, browser is working
    return true;
  } finally {
    await page.close();
  }
};

export { init, close, print, restart, healthCheck };
