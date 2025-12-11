import { runServer } from "@gaumala/http-pdf-printer";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const generateHTML = async (data) => {
  // Extract name from data, default to "Guest" if not provided
  const name = data?.name || "Guest";
  
  // HTML with external CSS reference
  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Sample PDF Document</title>
    <link rel="stylesheet" href="/style.css">
</head>
<body>
    <h1>Sample PDF Document</h1>
    <div class="content">
        <div class="greeting">
            <p>Hello, <strong>${name}</strong>!</p>
        </div>
        <p>This is a sample PDF document generated from hardcoded HTML.</p>
        <p>The request data received was:</p>
        <div class="data">
            <pre>${JSON.stringify(data, null, 2)}</pre>
        </div>
    </div>
</body>
</html>
  `.trim();
};

const main = async () => {
  // Build absolute path to sample/static directory
  const staticDir = join(__dirname, "static");
  
  console.log(`Starting server with static directory: ${staticDir}`);
  
  const stop = await runServer({
    generateHTML,
    staticDir,
  });
  
  console.log("Server started. Press Ctrl+C to stop.");
  
  // Handle graceful shutdown
  process.on("SIGINT", () => {
    console.log("\nShutting down servers...");
    stop();
    process.exit(0);
  });
  
  process.on("SIGTERM", () => {
    console.log("\nShutting down servers...");
    stop();
    process.exit(0);
  });
};

main().catch((err) => {
  console.error("Error starting server:", err);
  process.exit(1);
});

