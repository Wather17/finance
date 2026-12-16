import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

const HOST = "127.0.0.1";
const HEALTH_TIMEOUT_MS = 30_000;
const HEALTH_POLL_INTERVAL_MS = 200;
const SHUTDOWN_TIMEOUT_MS = 5_000;

const SMOKE_ROUTES = [
  { path: "/api/health", verifyJson: true },
  { path: "/", verifyJson: false },
  { path: "/despesas", verifyJson: false },
  { path: "/metas", verifyJson: false },
  { path: "/manifest.webmanifest", verifyJson: false },
  { path: "/icons/icon-192x192.png", verifyJson: false },
];

function parseCliArgs(argv) {
  const options = {
    serverPath: process.env.SMOKE_SERVER_PATH || "",
    cwd: process.env.SMOKE_CWD || "",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--server" && argv[i + 1]) {
      options.serverPath = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--server=")) {
      options.serverPath = arg.slice("--server=".length);
    } else if (arg === "--cwd" && argv[i + 1]) {
      options.cwd = argv[i + 1];
      i += 1;
    } else if (arg.startsWith("--cwd=")) {
      options.cwd = arg.slice("--cwd=".length);
    }
  }

  return options;
}

function findFreePort(host = HOST) {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, host, () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close(() => {
          reject(new Error("Não foi possível alocar uma porta livre."));
        });
        return;
      }
      const { port } = address;
      server.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(port);
      });
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitForHealth(baseUrl, childState) {
  const deadline = Date.now() + HEALTH_TIMEOUT_MS;
  let lastError = "Servidor ainda não respondeu.";

  while (Date.now() < deadline) {
    if (childState.exited) {
      throw new Error(
        `Servidor encerrou prematuramente (code=${childState.exitCode}, signal=${childState.signal}).`,
      );
    }

    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.status === 200) {
        const body = await response.json();
        if (body?.status === "ok" && body?.db === "connected") {
          return;
        }
        lastError = `Payload inesperado em /api/health: ${JSON.stringify(body)}`;
      } else {
        await response.arrayBuffer();
        lastError = `HTTP ${response.status} em /api/health`;
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    await sleep(HEALTH_POLL_INTERVAL_MS);
  }

  throw new Error(
    `Timeout (${HEALTH_TIMEOUT_MS}ms) aguardando /api/health: ${lastError}`,
  );
}

async function verifyRoutes(baseUrl) {
  for (const route of SMOKE_ROUTES) {
    const url = `${baseUrl}${route.path}`;
    const response = await fetch(url);
    if (response.status !== 200) {
      await response.arrayBuffer();
      throw new Error(`Rota ${route.path} retornou HTTP ${response.status} (esperado 200).`);
    }

    if (route.verifyJson) {
      const payload = await response.json();
      if (payload?.status !== "ok" || payload?.db !== "connected") {
        throw new Error(
          `Rota ${route.path} retornou payload inválido: ${JSON.stringify(payload)}`,
        );
      }
    } else {
      await response.arrayBuffer();
    }

    console.log(`[smoke] OK 200 ${route.path}`);
  }
}

async function stopChildProcess(child, childState) {
  if (!child || childState.exited) {
    return;
  }

  child.kill("SIGTERM");

  const deadline = Date.now() + SHUTDOWN_TIMEOUT_MS;
  while (!childState.exited && Date.now() < deadline) {
    await sleep(100);
  }

  if (!childState.exited) {
    child.kill("SIGKILL");
    await sleep(200);
  }
}

async function main() {
  const options = parseCliArgs(process.argv.slice(2));
  const port = await findFreePort(HOST);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "finance-smoke-"));
  const dbPath = path.join(tempDir, "finance.db");
  const baseUrl = `http://${HOST}:${port}`;

  const childCwd = options.cwd
    ? path.resolve(process.cwd(), options.cwd)
    : process.cwd();

  let commandArgs;
  if (options.serverPath) {
    const resolvedServer = path.resolve(process.cwd(), options.serverPath);
    if (!fs.existsSync(resolvedServer)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      throw new Error(`Servidor customizado não encontrado: ${resolvedServer}`);
    }
    commandArgs = [resolvedServer];
  } else {
    const nextBin = path.resolve(process.cwd(), "node_modules/next/dist/bin/next");
    if (!fs.existsSync(nextBin)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      throw new Error(`Binário do Next.js não encontrado em ${nextBin}.`);
    }
    commandArgs = [nextBin, "start", "-H", HOST, "-p", String(port)];
  }

  const outputChunks = [];
  const childState = {
    exited: false,
    exitCode: null,
    signal: null,
  };

  console.log(`[smoke] Subindo servidor em ${baseUrl} com DATABASE_PATH=${dbPath}`);

  const child = spawn(process.execPath, commandArgs, {
    cwd: childCwd,
    env: {
      ...process.env,
      NODE_ENV: "production",
      PORT: String(port),
      HOSTNAME: HOST,
      DATABASE_PATH: dbPath,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const appendLog = (chunk) => {
    outputChunks.push(chunk.toString("utf8"));
    if (outputChunks.length > 100) {
      outputChunks.shift();
    }
  };

  child.stdout?.on("data", appendLog);
  child.stderr?.on("data", appendLog);
  child.on("exit", (code, signal) => {
    childState.exited = true;
    childState.exitCode = code;
    childState.signal = signal;
  });

  const handleTermination = async (signalName) => {
    await stopChildProcess(child, childState);
    fs.rmSync(tempDir, { recursive: true, force: true });
    process.exit(signalName === "SIGINT" ? 130 : 143);
  };

  process.once("SIGINT", () => void handleTermination("SIGINT"));
  process.once("SIGTERM", () => void handleTermination("SIGTERM"));

  try {
    await waitForHealth(baseUrl, childState);
    await verifyRoutes(baseUrl);
    console.log("[smoke] Todas as rotas responderam HTTP 200 com sucesso.");
  } catch (error) {
    const logs = outputChunks.join("").trim();
    if (logs) {
      console.error("[smoke] Logs recentes do servidor:\n" + logs);
    }
    throw error;
  } finally {
    await stopChildProcess(child, childState);
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(
    "[smoke] Falha:",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
});
