import http from "node:http";
import { streamToString } from "@gaumala/utils/stream.js";
import { v4 as uuidv4 } from "uuid";
import cron from "node-cron";

import { serveBinaryFile } from "./http.js";
import { runDocServer, addDoc, rmDoc } from "./doc-server.js";
import * as PDFPrinter from "./pdf-printer.js";

const uuidgen = () => uuidv4();

const DEFAULT_HOST = "localhost"
const DEFAULT_PORT = 12480

const CONTENT_TYPE_JSON = "application/json";
const CONTENT_TYPE_PDF = "application/pdf";

const parseJSONReqBody = async (req) => {
  const contentType = req.headers["content-type"];
  if (contentType !== CONTENT_TYPE_JSON) {
    return { inputError: new Error("Expected JSON Content type") };
  }

  try {
    const body = await streamToString(req);
    return { body: JSON.parse(body) };
  } catch (err) {
    return { inputError: err };
  }
};

const printRequestHandler = async (deps, req, res) => {
  const { body, inputError } = await parseJSONReqBody(req);
  if (inputError) {
    res.writeHead(400);
    res.write(inputError.message);
    res.end();
    return;
  }

  const html = await deps.generateHTML(body);

  if (html === null) {
    res.writeHead(400);
    res.write("failed to create HTML from request body");
    res.end();
    return;
  }

  const docUuid = uuidgen();
  
  // Register the HTML document
  console.log("Registering HTML document", docUuid);
  const registered = await addDoc(deps.docServerUrl, docUuid, html);
  if (!registered) {
    console.error("Failed to register HTML document", docUuid);
    res.writeHead(500);
    res.write("Failed to register HTML document");
    res.end();
    return;
  }
  console.log("HTML document registered", docUuid);

  const pageUrl = `${deps.docServerUrl}/doc/html/${docUuid}`;
  const pdfPath = `/tmp/${uuidgen()}.pdf`;
  try {
    // once the doc server is up and running we can actually print the PDF
    console.log("Printing PDF", docUuid);
    await PDFPrinter.print({ pageUrl, outputPath: pdfPath });
    console.log("PDF printed", docUuid);
    serveBinaryFile(res, {
      contentPath: pdfPath,
      contentType: CONTENT_TYPE_PDF,
      disposable: true,
    });
  } finally {
    // Clean up: delete the HTML document
    console.log("Removing HTML document", docUuid);
    await rmDoc(deps.docServerUrl, docUuid);
    console.log("HTML document removed", docUuid);
  }
};

const restartRequestHandler = async (req, res) => {
  await PDFPrinter.restart();
  res.writeHead(200);
  res.end();
};

const healthRequestHandler = async (req, res) => {
  try {
    await PDFPrinter.healthCheck();
    
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.write(JSON.stringify({ 
      status: 'healthy', 
      timestamp: new Date().toISOString() 
    }));
    res.end();
    
  } catch (error) {
    res.writeHead(503, { 'Content-Type': 'application/json' });
    res.write(JSON.stringify({ 
      status: 'unhealthy', 
      error: error.message,
      timestamp: new Date().toISOString() 
    }));
    res.end();
  }
};

const requestHandler = (deps) => (req, res) => {
  const reqPath = req.url;
  
  // Allow GET for health checks
  if (req.method === "GET" && reqPath === "/health") {
    healthRequestHandler(req, res);
    return;
  }
  
  if (req.method !== "PUT") {
    // Only allow PUT for other endpoints
    res.writeHead(404);
    res.end();
    return;
  }

  switch (reqPath) {
    case "/print": {
      // submits data to download a dynamically generated PDF
      printRequestHandler(deps, req, res);
      break;
    }
    case "/restart": {
      // restarts the chrome instance that generates PDFs
      // should be done periodically to avoid memory leaks
      restartRequestHandler(req, res);
      break;
    }
    default: {
      // respond with not found
      res.writeHead(404);
      res.end();
    }
  }
};

export const runServer = async (opts = {}) => {
  PDFPrinter.init();

  const host = opts.host || DEFAULT_HOST;
  const port = opts.port || DEFAULT_PORT;
  const serverUrl = `http://${host}:${port}`;

  // Validate inputs
  if (opts.port !== undefined && typeof opts.port !== 'number') {
    throw new Error('port must be a number');
  }
  if (typeof opts.generateHTML !== 'function') {
    throw new Error('generateHTML must be a function');
  }
  if (typeof opts.staticDir !== 'string') {
    throw new Error('staticDir must be a string (absolute path)');
  }

  // Start the doc server on port + 1
  const docServerPort = port + 1;
  const docServerUrl = `http://${host}:${docServerPort}`;
  const stopDocServer = await runDocServer({
    staticDir: opts.staticDir,
    port: docServerPort,
  });

  const deps = {
    generateHTML: opts.generateHTML,
    staticDir: opts.staticDir,
    docServerUrl,
  };
  const server = http.createServer(requestHandler(deps));
  
  // Wait for the server to start listening
  await new Promise((resolve) => {
    server.listen(port, () => {
      console.log(`Server running at ${serverUrl}`);
      console.log(`Doc server running at ${docServerUrl}`);
      resolve();
    });
  });
  
  // Set up scheduled restarts (default to daily at midnight)
  const restartSchedule = opts.restartSchedule || "0 0 * * *";
  const restartJob = cron.schedule(restartSchedule, () => {
    console.log("Scheduled restart triggered");
    PDFPrinter.restart()
      .then(() => console.log("Scheduled restart completed"))
      .catch(err => console.error("Error during scheduled restart:", err));
  });
  
  console.log(`Scheduled restarts configured: ${restartSchedule}`);
  
  // Return a single function to stop both servers and cron job
  return () => {
    restartJob.destroy();
    server.close();
    stopDocServer();
  };
};

