import { mkdir, access } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
await mkdir(".demo", { recursive: true });
if (process.platform === "win32") {
  try {
    await access(".demo/mongod.exe");
  } catch {
    console.log("MongoDB will be downloaded by mongodb-memory-server on first run.");
  }
  try {
    await access(".demo/redis/Redis-8.12.0-Windows-x64-msys2/redis-server.exe");
  } catch {
    const url =
      "https://github.com/redis-windows/redis-windows/releases/download/8.12.0/Redis-8.12.0-Windows-x64-msys2.zip";
    console.log(
      "Downloading community Redis Windows build for local development only. Production uses managed Redis/Valkey.",
    );
    const download = spawnSync(
      "curl.exe",
      [
        "--location",
        "--fail",
        "--silent",
        "--show-error",
        "--continue-at",
        "-",
        "--max-time",
        "1200",
        "--retry",
        "2",
        "--output",
        ".demo/redis-download.zip",
        url,
      ],
      { stdio: "inherit", windowsHide: true },
    );
    if (download.status !== 0)
      throw new Error(
        "Redis download failed. Rerun this resumable setup command.",
      );
    const ps = process.env.POWERSHELL_PATH || "powershell.exe";
    const unpack = spawnSync(
      ps,
      [
        "-NoProfile",
        "-Command",
        `Expand-Archive -LiteralPath '${path.resolve(".demo/redis-download.zip").replaceAll("'", "''")}' -DestinationPath '${path.resolve(".demo/redis").replaceAll("'", "''")}' -Force`,
      ],
      { stdio: "inherit", windowsHide: true },
    );
    if (unpack.status !== 0) throw new Error("Redis extraction failed");
    console.log("Redis extracted.");
  }
}
