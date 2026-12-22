---
name: map-anything
description: >-
  Use when reconstructing metric 3D scene geometry, depth maps, point clouds, or
  camera poses/intrinsics from single or multi-view images (with optional
  calibration, pose, or depth hints) using Meta's MapAnything
  (`facebookresearch/map-anything`, `facebook/map-anything`).
---

# Meta MapAnything (`facebookresearch/map-anything`)

Universal feed-forward transformer framework by Meta Reality Labs & CMU for metric 3D reconstruction and camera parameter estimation from one or more images.

## Prerequisites & Setup

- **Python:** 3.12+ (recommended via Conda)
- **GPU:** CUDA-capable GPU recommended (mixed precision `bf16` or `fp16`)
- **Repository:** `https://github.com/facebookresearch/map-anything`
- **Model Weights:** `facebook/map-anything` (downloaded automatically from Hugging Face)

```bash
git clone https://github.com/facebookresearch/map-anything.git
cd map-anything

conda create -n mapanything python=3.12 -y
conda activate mapanything

# Install PyTorch with CUDA matching your system first, then:
pip install -e .
# Optional full dependencies (e.g. demo/visualization extras):
# pip install -e ".[all]"
```

## Core Inference Workflow

### 1. Image-Only Multi-View or Monocular Reconstruction

```python
import torch
from mapanything.models import MapAnything
from mapanything.utils.image import load_images

image_paths = ["path/to/image1.jpg", "path/to/image2.jpg"]
views = load_images(image_paths)

device = "cuda" if torch.cuda.is_available() else "cpu"
model = MapAnything.from_pretrained("facebook/map-anything").to(device)
model.eval()

with torch.no_grad():
    predictions = model.infer(
        views,
        memory_efficient_inference=True,
        use_amp=True,
        amp_dtype="bf16",  # Use "fp16" if GPU does not support bf16
        apply_mask=True,
        apply_confidence_mask=True,
    )
```

### 2. Multi-Modal Hints (Optional Intrinsics, Poses, or Depth)

Inject known camera intrinsics, 4x4 `cam2world` extrinsics, or depth hints into individual view dictionaries before calling `model.infer(views)`:

```python
views[0].update({
    "intrinsics": torch.tensor(
        [[734.4, 0.0, 320.0], [0.0, 734.4, 240.0], [0.0, 0.0, 1.0]]
    ),
    "camera_poses": torch.eye(4),  # 4x4 cam2world extrinsics matrix
    "is_metric_scale": torch.tensor([True]),
})

predictions = model.infer(views)
```

## Supported Tasks

- **Uncalibrated SfM:** Reconstruct metric 3D geometry and camera poses from raw images.
- **Calibrated MVS:** Incorporate known camera intrinsics for tighter geometric accuracy.
- **Monocular Metric Depth:** Estimate metric depth from a single image.
- **Depth Completion & Localization:** Fuse partial depth or pose priors with RGB views.

## Verification

- Verify `torch.cuda.is_available()` is `True` before running multi-view batches.
- Inspect `predictions` keys and shapes, and confirm confidence-masked point clouds / depth maps are non-empty before exporting to Blender, Three.js, or Unreal.
