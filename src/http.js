import http from "node:http";
import fs from "node:fs/promises";
import { createReadStream, unlink } from "node:fs";

const deleteFile = (filePath) => {
  unlink(filePath, (err) => {
    if (err) console.error('Error deleting file:', err);
  });
};

const getContentTypeFromPath = (filePath) => {
  const ext = filePath.split('.').pop()?.toLowerCase();
  
  const contentTypes = {
    // Images
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    svg: "image/svg+xml",
    webp: "image/webp",
    ico: "image/x-icon",
    // Fonts
    otf: "application/x-font-opentype",
    ttf: "font/ttf",
    woff: "font/woff",
    woff2: "font/woff2",
    eot: "application/vnd.ms-fontobject",
    // Text/CSS/JS
    css: "text/css",
    js: "application/javascript",
    json: "application/json",
    html: "text/html",
    txt: "text/plain",
    xml: "application/xml",
  };
  
  return contentTypes[ext] || "application/octet-stream";
};

const serveBinaryFile = async (
  res,
  { contentPath, contentType, disposable },
) => {
  const { error, size: contentSize } = await fs
    .stat(contentPath)
    .catch((error) => ({ error }));
  if (error) {
    res.writeHead(404);
    res.end();
    return;
  }

  const readStream = createReadStream(contentPath, { highWaterMark: 4096 });
  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": contentSize,
  });
  readStream.on("data", (chunk) => {
    res.write(chunk);
  });
  readStream.on("error", (e) => {
    res.end();
    if (disposable) {
      deleteFile(contentPath);
    }
  });
  readStream.on("end", () => {
    res.end();
    if (disposable) {
      deleteFile(contentPath);
    }
  });
};

const sendHttpRequest = (url, options = {}) => {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const requestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname,
      method: options.method || "GET",
      headers: options.headers || {},
    };

    const req = http.request(requestOptions, (res) => {
      let data = "";
      res.on("data", (chunk) => {
        data += chunk;
      });
      res.on("end", () => {
        resolve({
          ok: res.statusCode >= 200 && res.statusCode < 300,
          status: res.statusCode,
          statusText: res.statusMessage,
          text: async () => data,
        });
      });
    });

    req.on("error", (err) => {
      reject(err);
    });

    if (options.body) {
      req.write(options.body);
    }

    req.end();
  });
};

export {
  getContentTypeFromPath,
  serveBinaryFile,
  deleteFile,
  sendHttpRequest,
};
