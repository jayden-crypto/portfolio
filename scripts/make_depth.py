"""Depth map for the hero's sensor view.

Reads  public/assets/me.jpg
Writes public/assets/me-depth.png  — 16-bit grayscale master, same resolution, near = bright.
       public/assets/me-depth.webp — 8-bit copy for the web (browsers decode PNGs to 8 bits anyway).

Model: Depth Anything V2 Small via the transformers depth-estimation pipeline.
It downloads once (~100 MB) into the Hugging Face cache, not the repo.

Run with `npm run depth` (uses scripts/.venv). To change the portrait, replace
public/assets/me.jpg and re-run; no code changes are needed.
"""

from pathlib import Path

import numpy as np
import torch
from PIL import Image
from transformers import pipeline

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "public/assets/me.jpg"
OUT = ROOT / "public/assets/me-depth.png"
OUT_WEB = ROOT / "public/assets/me-depth.webp"
MODEL = "depth-anything/Depth-Anything-V2-Small-hf"


def main() -> None:
    if not SRC.exists():
        raise SystemExit(f"missing {SRC.relative_to(ROOT)}")

    device = "mps" if torch.backends.mps.is_available() else "cpu"
    estimator = pipeline("depth-estimation", model=MODEL, device=device)

    image = Image.open(SRC).convert("RGB")
    w, h = image.size
    result = estimator(image)

    # predicted_depth is relative inverse depth (disparity): larger = nearer.
    pred = result["predicted_depth"]
    if pred.ndim == 2:
        pred = pred[None, None]
    elif pred.ndim == 3:
        pred = pred[None]
    pred = torch.nn.functional.interpolate(pred.float().cpu(), size=(h, w), mode="bicubic", align_corners=False)
    depth = pred[0, 0].numpy()

    # Robust normalisation: clip the extreme 0.5% so a few outliers don't flatten the range.
    lo, hi = np.percentile(depth, [0.5, 99.5])
    depth = np.clip((depth - lo) / max(hi - lo, 1e-6), 0.0, 1.0)

    Image.fromarray((depth * 65535.0 + 0.5).astype(np.uint16)).save(OUT)
    Image.fromarray((depth * 255.0 + 0.5).astype(np.uint8), mode="L").save(OUT_WEB, quality=92, method=6)
    print(f"wrote {OUT.relative_to(ROOT)} {w}x{h} (16-bit, near = bright) on {device}")
    print(f"wrote {OUT_WEB.relative_to(ROOT)} ({OUT_WEB.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
