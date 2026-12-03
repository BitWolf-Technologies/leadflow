import { MongoMemoryReplSet } from "mongodb-memory-server";
import { spawn } from "node:child_process";
import { mkdir, access, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import net from "node:net";
import "dotenv/config";
await mkdir(".demo/mongo", { recursive: true });
await mkdir(".demo/redis-data", { recursive: true });
try {
  await access(".env");
} catch {
  await writeFile(".env", await readFile(".env.example", "utf8"));
}
const children = [];
const logs = [];
let mongo;
let closing = false;
function run(name, command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: process.cwd(),
    env: {
      ...process.env,
      ...(name === "build"
        ? { NODE_ENV: "production" }
        : name === "web"
          ? {
              NODE_ENV: process.argv.includes("--production")
                ? "production"
                : "development",
            }
          : {}),
    },
    windowsHide: true,
    ...options,
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push(child);
  child.stdout.on("data", (b) => process.stdout.write(`[${name}] ${b}`));
  child.stderr.on("data", (b) => process.stderr.write(`[${name}] ${b}`));
  child.on("error", (e) => console.error(`${name}: ${e.message}`));
  return child;
}
function npm(name, args) {
  return process.platform === "win32"
    ? run(name, process.env.ComSpec || "cmd.exe", [
        "/d",
        "/s",
        "/c",
        `npm ${args.join(" ")}`,
      ])
    : run(name, "npm", args);
}
const waitExit = (child) =>
  new Promise((resolve, reject) =>
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`Process exited ${code}`)),
    ),
  );
async function tcp(port) {
  return new Promise((resolve) => {
    const s = net.connect({ host: "127.0.0.1", port });
    s.on("connect", () => {
      s.destroy();
      resolve(true);
    });
    s.on("error", () => resolve(false));
  });
}
async function shutdown(code = 0) {
  if (closing) return;
  closing = true;
  for (const child of children) {
    if (process.platform === "win32")
      spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
        windowsHide: true,
        stdio: "ignore",
      });
    else child.kill("SIGTERM");
  }
  if (mongo) await mongo.stop({ doCleanup: false });
  for (const f of logs) await f.close();
  process.exit(code);
}
process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
try {
  if ((await tcp(27019)) || (await tcp(6381)))
    throw new Error(
      "Local demo ports 27019 / 6381 are in use. Stop the previous LeadFlow demo first.",
    );
  let systemBinary;
  try {
    await access(".demo/mongod.exe");
    systemBinary = path.resolve(".demo/mongod.exe");
  } catch {
    /* use managed development binary */
  }
  mongo = await MongoMemoryReplSet.create({
    binary: {
      ...(systemBinary ? { systemBinary } : {}),
      downloadDir: path.resolve(".demo/binaries"),
    },
    instanceOpts: [{ port: 27019, dbPath: path.resolve(".demo/mongo") }],
    replSet: { name: "leadflow", count: 1, storageEngine: "wiredTiger" },
  });
  process.env.MONGODB_URI = mongo.getUri("leadflow");
  process.env.REDIS_URL = "redis://127.0.0.1:6381";
  await writeFile(".demo/mongo-uri", process.env.MONGODB_URI);
  const redisBinary =
    process.platform === "win32"
      ? path.resolve(
          ".demo/redis/Redis-8.12.0-Windows-x64-msys2/redis-server.exe",
        )
      : "redis-server";
  run(
    "redis",
    redisBinary,
    [
      "--bind",
      "127.0.0.1",
      "--port",
      "6381",
      "--appendonly",
      "yes",
      "--appendfsync",
      "always",
      "--save",
      "",
      "--maxmemory-policy",
      "noeviction",
      "--dir",
      ".",
    ],
    { cwd: path.resolve(".demo/redis-data") },
  );
  for (let i = 0; i < 80 && !(await tcp(6381)); i++)
    await new Promise((r) => setTimeout(r, 250));
  if (!(await tcp(6381)))
    throw new Error(
      "Redis did not start. Run node scripts/setup-local.mjs first.",
    );
  await waitExit(npm("migration", ["run", "db:migrate"]));
  if (process.argv.includes("--infra-only")) {
    console.log("MongoDB replica set and persistent Redis ready.");
  } else {
    const production = process.argv.includes("--production");
    if (production) await waitExit(npm("build", ["run", "build"]));
    npm("api", ["run", production ? "start" : "dev", "-w", "@leadflow/api"]);
    npm("worker", [
      "run",
      production ? "worker" : "worker:dev",
      "-w",
      "@leadflow/api",
    ]);
    npm("web", ["run", production ? "start" : "dev", "-w", "@leadflow/web"]);
    console.log(
      "Open http://localhost:3300 — LeadFlow. Ctrl+C stops this demo. Data persists in .demo.",
    );
  }
  await writeFile(
    ".demo/pids.json",
    JSON.stringify(
      { launcher: process.pid, children: children.map((c) => c.pid) },
      null,
      2,
    ),
  );
} catch (e) {
  console.error(e);
  await shutdown(1);
}
