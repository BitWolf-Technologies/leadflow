import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { Queue, Worker } from "bullmq";
const dataDir = path.resolve(".demo/redis-persistence");
await mkdir(dataDir, { recursive: true });
const connection = {
  host: "127.0.0.1",
  port: 6382,
  maxRetriesPerRequest: null,
};
const queueName = `leadflow-persistence-${Date.now()}`;
let server, queue, worker;
function start() {
  const binary =
    process.platform === "win32"
      ? path.resolve(
          ".demo/redis/Redis-8.12.0-Windows-x64-msys2/redis-server.exe",
        )
      : "redis-server";
  server = spawn(
    binary,
    [
      "--bind",
      "127.0.0.1",
      "--port",
      "6382",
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
    { cwd: dataDir, stdio: "ignore", windowsHide: true },
  );
  server.on("error", (e) => console.error(e.message));
}
async function stop() {
  if (!server || server.exitCode !== null) return;
  const done = new Promise((r) => server.once("exit", r));
  server.kill("SIGKILL");
  await done;
}
async function waitFor(check) {
  for (let i = 0; i < 100; i++) {
    try {
      if (await check()) return;
    } catch {
      /* reconnecting */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Persistence verification timed out");
}
try {
  start();
  queue = new Queue(queueName, { connection });
  await queue.waitUntilReady();
  await queue.add(
    "proof",
    { fictional: true, checkpoint: "disk-persistence" },
    { jobId: "persisted-job" },
  );
  await (await queue.client).call("WAITAOF", 1, 0, 2000);
  await queue.close();
  await stop();
  start();
  queue = new Queue(queueName, { connection });
  await queue.waitUntilReady();
  const recovered = await queue.getJob("persisted-job");
  if (
    !recovered ||
    recovered.data.checkpoint !== "disk-persistence" ||
    (await recovered.getState()) !== "waiting"
  )
    throw new Error("Waiting job did not survive Redis process termination");
  worker = new Worker(
    queueName,
    async (job) => ({ recovered: job.data.checkpoint === "disk-persistence" }),
    { connection },
  );
  await waitFor(async () => (await recovered.getState()) === "completed");
  const completed = await queue.getJob("persisted-job");
  if (!completed.returnvalue?.recovered)
    throw new Error("Recovered job was not consumed");
  const result = {
    passed: true,
    verified: [
      "AOF fsync acknowledged",
      "Redis process force-terminated",
      "Waiting job restored from disk",
      "Dedicated worker consumed recovered job",
    ],
    checkedAt: new Date().toISOString(),
  };
  await writeFile(
    ".demo/redis-persistence.json",
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result, null, 2));
} finally {
  await worker?.close();
  await queue?.close();
  await stop();
}
