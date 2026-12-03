import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    env: {
      QUEUE_NAME: "leadflow-verification",
      MONGODB_URI:
        process.env.TEST_MONGODB_URI ||
        "mongodb://127.0.0.1:27019/leadflow_test?replicaSet=leadflow",
    },
    include: ["packages/**/*.test.ts", "apps/api/src/tests/**/*.test.ts"],
    testTimeout: 45000,
    hookTimeout: 60000,
    fileParallelism: false,
  },
});
