const target = process.argv[2] || "http://localhost:3300/api/health";
let ready = false;
for (let i = 0; i < 120; i++) {
  try {
    const r = await fetch(target, { signal: AbortSignal.timeout(2000) });
    if (r.ok) {
      ready = true;
      break;
    }
  } catch {
    /* process is still starting */
  }
  await new Promise((r) => setTimeout(r, 1000));
}
if (!ready) throw new Error(`Service did not become ready: ${target}`);
console.log(`Ready: ${target}`);
