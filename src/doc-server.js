import http from "node:http";
import path from "node:path";
import { streamToString } from "@gaumala/utils/stream.js";
import { isParentDir } from "@gaumala/utils/path.js";

import { getContentTypeFromPath, serveBinaryFile, sendHttpRequest } from "./http.js";

// Mutable map to store HTML documents by UUID
const htmlDocuments = new Map();

const parseTextBody = async (req) => {
  try {
    const body = await streamToString(req);
    return { body };
  } catch (err) {
    return { error: err };
  }
};

const getStaticPath = (staticDir, reqPath) => {
  // Remove leading slash and join with staticDir
  const normalizedPath = reqPath.startsWith("/") ? reqPath.substring(1) : reqPath;
  const actualPath = path.join(staticDir, normalizedPath);
  
  // Security check: ensure the resolved path is within staticDir
  if (isParentDir(staticDir, actualPath)) {
    return actualPath;
  }
  return null;
};

const requestHandler = (staticDir) => (req, res) => {
  const reqPath = req.url;
  const method = req.method;

  // Handle document endpoints
  const docMatch = reqPath.match(/^\/doc\/html\/([^/]+)$/);
  if (docMatch) {
    const uuid = docMatch[1];

    if (method === "PUT") {
      // Register a new HTML document
      parseTextBody(req).then(({ body, error }) => {
        if (error) {
          res.writeHead(400);
          res.write(error.message);
          res.end();
          return;
        }
        htmlDocuments.set(uuid, body);
        res.writeHead(200);
        res.end();
      });
      return;
    }

    if (method === "GET") {
      // Retrieve a registered HTML document
      const html = htmlDocuments.get(uuid);
      if (!html) {
        res.writeHead(404);
        res.write("Not found");
        res.end();
        return;
      }
      res.writeHead(200, {
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(html),
      });
      res.write(html);
      res.end();
      return;
    }

    if (method === "DELETE") {
      // Remove a registered HTML document
      const deleted = htmlDocuments.delete(uuid);
      res.writeHead(deleted ? 200 : 404);
      res.end();
      return;
    }

    // Method not allowed
    res.writeHead(405);
    res.end();
    return;
  }

  // Serve static files from staticDir at root
  const staticPath = getStaticPath(staticDir, reqPath);
  if (staticPath) {
    serveBinaryFile(res, {
      contentPath: staticPath,
      contentType: getContentTypeFromPath(staticPath),
    });
    return;
  }

  // Not found
  res.writeHead(404);
  res.write("Not found");
  res.end();
};

export const runDocServer = ({ staticDir, port }) => {
  const server = http.createServer(requestHandler(staticDir));
  
  return new Promise((resolve) => {
    server.listen(port, () => {
      resolve(() => server.close());
    });
  });
};

export const addDoc = async (docServerUrl, uuid, html) => {
  const url = `${docServerUrl}/doc/html/${uuid}`;
  const res = await sendHttpRequest(url, {
    method: "PUT",
    body: html,
  });
  return res.ok;
};

export const rmDoc = async (docServerUrl, uuid) => {
  const url = `${docServerUrl}/doc/html/${uuid}`;
  try {
    await sendHttpRequest(url, {
      method: "DELETE",
    });
  } catch (err) {
    // Ignore errors when removing documents
  }
};

