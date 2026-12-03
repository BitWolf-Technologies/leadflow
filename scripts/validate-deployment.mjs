import { readFile, writeFile, mkdir } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import Ajv from "ajv/dist/2020.js";
import { parse } from "yaml";
await mkdir(".demo", { recursive: true });
const file = ".demo/render-schema.json";
const fetched = spawnSync(
  process.platform === "win32" ? "curl.exe" : "curl",
  [
    "--fail",
    "--silent",
    "--show-error",
    "--location",
    "--max-time",
    "45",
    "--output",
    file,
    "https://render.com/schema/render.yaml.json",
  ],
  { stdio: "inherit", windowsHide: true },
);
if (fetched.status !== 0)
  throw new Error(
    "Could not retrieve current Render schema. Validation not performed.",
  );
const schema = JSON.parse(await readFile(file, "utf8"));
const ajv = new Ajv({ allErrors: true, strict: false, validateFormats: false });
const validate = ajv.compile(schema);
const blueprint = parse(await readFile("render.yaml", "utf8"));
if (!validate(blueprint)) {
  console.error(validate.errors);
  process.exit(1);
}
const web = JSON.parse(await readFile("apps/web/vercel.json", "utf8"));
if (web.framework !== "nextjs" || !web.buildCommand)
  throw new Error("Missing web build configuration.");
const result = {
  renderSchema: "https://render.com/schema/render.yaml.json",
  valid: true,
  checkedAt: new Date().toISOString(),
  scope:
    "Structural schema validation; cloud resources and credentials not deployed or verified.",
};
await writeFile(
  ".demo/deployment-validation.json",
  JSON.stringify(result, null, 2),
);
console.log(JSON.stringify(result, null, 2));
