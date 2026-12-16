import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

function parseVersionArg(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--version" && argv[i + 1]) {
      return argv[i + 1];
    }
    if (arg.startsWith("--version=")) {
      return arg.slice("--version=".length);
    }
  }
  return process.env.RELEASE_VERSION || "";
}

function assertExists(targetPath, hint) {
  if (!fs.existsSync(targetPath)) {
    throw new Error(`Arquivo ou diretório ausente: ${targetPath}. ${hint}`);
  }
}

function computeSha256(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function main() {
  const rootDir = process.cwd();
  const packageJsonPath = path.join(rootDir, "package.json");
  assertExists(packageJsonPath, "Execute o script na raiz do repositório.");

  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
  const rawVersion = parseVersionArg(process.argv.slice(2)) || packageJson.version;
  const version = String(rawVersion).trim().replace(/^v/, "");

  if (!version || /[/\\]/.test(version)) {
    throw new Error(`Versão inválida para empacotamento: "${rawVersion}".`);
  }

  const standaloneDir = path.join(rootDir, ".next", "standalone");
  const staticDir = path.join(rootDir, ".next", "static");
  const publicDir = path.join(rootDir, "public");
  const startScriptSrc = path.join(rootDir, "scripts", "release", "start.sh");

  assertExists(
    path.join(standaloneDir, "server.js"),
    "Execute `npm run build` com output: \"standalone\" antes de empacotar.",
  );
  assertExists(staticDir, "Execute `npm run build` antes de empacotar.");
  assertExists(publicDir, "Diretório public/ não encontrado.");
  assertExists(startScriptSrc, "Launcher scripts/release/start.sh não encontrado.");

  const distDir = path.join(rootDir, "dist");
  const stageDir = path.join(distDir, "finance");
  const tarballName = `finance-standalone-${version}.tar.gz`;
  const tarballPath = path.join(distDir, tarballName);
  const checksumsPath = path.join(distDir, "SHA256SUMS.txt");

  fs.rmSync(distDir, { recursive: true, force: true });
  fs.mkdirSync(distDir, { recursive: true });

  fs.cpSync(standaloneDir, stageDir, {
    recursive: true,
    verbatimSymlinks: true,
  });

  // Garante que arquivos de runtime/ambiente local não vazem para o pacote.
  for (const entry of fs.readdirSync(stageDir)) {
    if (
      entry === "data" ||
      entry.startsWith(".env") ||
      entry.includes(".db")
    ) {
      fs.rmSync(path.join(stageDir, entry), { recursive: true, force: true });
    }
  }

  const stageStaticDir = path.join(stageDir, ".next", "static");
  fs.mkdirSync(path.dirname(stageStaticDir), { recursive: true });
  fs.cpSync(staticDir, stageStaticDir, { recursive: true });

  const stagePublicDir = path.join(stageDir, "public");
  fs.cpSync(publicDir, stagePublicDir, { recursive: true });

  const stageStartScript = path.join(stageDir, "start.sh");
  fs.copyFileSync(startScriptSrc, stageStartScript);
  fs.chmodSync(stageStartScript, 0o755);

  execFileSync("tar", ["-czf", tarballPath, "-C", distDir, "finance"], {
    stdio: "inherit",
  });

  const sha256 = computeSha256(tarballPath);
  fs.writeFileSync(checksumsPath, `${sha256}  ${tarballName}\n`, "utf8");

  console.log(`[package] Pacote montado em ${stageDir}`);
  console.log(`[package] Tarball gerado: ${tarballPath}`);
  console.log(`[package] SHA256SUMS.txt gerado: ${checksumsPath}`);
  console.log(`[package] ${sha256}  ${tarballName}`);
}

try {
  main();
} catch (error) {
  console.error(
    "[package] Falha:",
    error instanceof Error ? error.message : String(error),
  );
  process.exit(1);
}
