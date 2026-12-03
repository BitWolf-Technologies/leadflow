import { MongoMemoryReplSet } from "mongodb-memory-server";
import { mkdir } from "node:fs/promises";
await mkdir(".demo/mongo-ci", { recursive: true });
const mongo = await MongoMemoryReplSet.create({
  instanceOpts: [{ port: 27019 }],
  replSet: { name: "leadflow", count: 1, storageEngine: "wiredTiger" },
});
console.log("CI MongoDB replica set ready on 27019.");
async function stop() {
  await mongo.stop();
  process.exit(0);
}
process.on("SIGTERM", () => void stop());
process.on("SIGINT", () => void stop());
