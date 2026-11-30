// detect-gpu fetches its benchmark tables from unpkg by default. Self-host them instead:
// no third-party request at runtime, and the version always matches the installed library.
import { cp, mkdir } from "node:fs/promises";

await mkdir("public/gpu-benchmarks", { recursive: true });
await cp("node_modules/detect-gpu/dist/benchmarks", "public/gpu-benchmarks", { recursive: true });
console.log("gpu benchmarks → public/gpu-benchmarks");
