// Tier detection, in its own tiny chunk (detect-gpu only, no three.js): the WebGL stage chunk is fetched
// only after this says the stage will run. `?tier=high|mid|low` overrides for testing.
import { getGPUTier } from "detect-gpu";
import type { Tier } from "@/lib/store";

/** Software rasterisers run WebGL on the CPU: the flight would freeze the page. They get the static site. */
const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render driver|microsoft basic/i;

function rendererName() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return null;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return name;
  } catch {
    return null;
  }
}

export async function detectTier(): Promise<Tier> {
  const forced = new URLSearchParams(location.search).get("tier");
  if (forced === "high" || forced === "mid" || forced === "low") return forced;
  const name = rendererName();
  if (!name || SOFTWARE.test(name)) return "low"; // no WebGL2, or no GPU
  try {
    // Benchmarks are self-hosted (scripts/copy-gpu-benchmarks.mjs): no third-party request.
    const r = await getGPUTier({ benchmarksURL: "/gpu-benchmarks" });
    if (r.tier >= 3 && !r.isMobile) return "high";
    if (r.tier >= 2) return "mid";
    return "low";
  } catch {
    return "low";
  }
}
