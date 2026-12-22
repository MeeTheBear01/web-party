---
name: unirig
description: UniRig (SIGGRAPH '25, Tsinghua & Tripo / VAST AI) automatic 3D rigging framework and SkinTokens guidance. Use when predicting skeletons and Bone-Point Cross Attention skinning weights for diverse 3D meshes (.obj, .fbx, .glb, .vrm), checking CUDA/PyTorch/spconv/torch_scatter environment readiness, or planning the 3-stage skeleton -> skinning -> merge pipeline.
---

# UniRig: One Model to Rig Them All

Open-source MIT-licensed automatic 3D skeletal rigging framework developed by Tsinghua University and Tripo (`VAST-AI-Research/UniRig`, SIGGRAPH '25 / ACM TOG). Unlike humanoid-only auto-riggers, UniRig handles humans, quadrupeds, winged creatures, monsters, and props using two stages:

1. **Skeleton Prediction:** GPT-like autoregressive transformer predicting topologically valid bone hierarchies via **Skeleton Tree Tokenization**.
2. **Skinning Weight & Attribute Prediction:** **Bone-Point Cross Attention** predicting per-vertex skinning weights from the predicted skeleton and mesh geometry.

> **Next-Gen Successor — SkinTokens:** VAST-AI-Research also announced **SkinTokens**, unifying skeleton and skinning prediction into a single autoregressive sequence via discrete skin tokens and Reinforcement Learning (reportedly **98%–133% skinning accuracy** and **17%–22% bone prediction** improvements over baselines).

## System Requirements & Installation

- **OS / GPU:** CUDA-enabled GPU with **at least 8 GB VRAM** for inference.
- **Python & PyTorch:** Python `3.11`, PyTorch `>= 2.3.1`, `numpy==1.26.4`.
- **Required Sparse/Graph Extensions:** `spconv-<cuda-version>`, `torch_scatter`, `torch_cluster` (installed from PyG wheels matching your `torch` + CUDA version), plus `flash_attn` (install from its upstream repo if wheels fail).
- **Pretrained Checkpoints & Datasets:**
  - Hugging Face models (`VAST-AI/UniRig`, Articulation-XL2.0 checkpoint) download automatically during inference.
  - **Rig-XL** (14,000+ rigged models via Objaverse `mapping.json`) and **VRoid** datasets are stored in compressed `float16` `raw_data.npz` format (`RawData.load(...).export_fbx(...)`).
  - Optional VRM support: install `blender/add-on-vrm-v2.20.77_modified.zip` into Blender.

```bash
git clone https://github.com/VAST-AI-Research/UniRig
cd UniRig
conda create -n UniRig python=3.11 -y && conda activate UniRig
python -m pip install torch torchvision
python -m pip install -r requirements.txt
python -m pip install spconv-cu121
python -m pip install torch_scatter torch_cluster -f https://data.pyg.org/whl/torch-2.3.1+cu121.html --no-cache-dir
python -m pip install numpy==1.26.4
```

## 3-Stage Inference Pipeline

Supported input mesh formats: `.obj`, `.fbx`, `.glb`, `.vrm`.

1. **Skeleton Prediction (`generate_skeleton.sh`):**
   ```bash
   bash launch/inference/generate_skeleton.sh --input examples/giraffe.glb --output results/giraffe_skeleton.fbx --seed 42
   ```
   Supports batch mode via `--input_dir` and `--output_dir`.
2. **Skinning Weight Prediction (`generate_skin.sh`):**
   ```bash
   bash launch/inference/generate_skin.sh --input results/giraffe_skeleton.fbx --output results/giraffe_skin.fbx
   ```
   *(Refine missing tail/wing/limb bones in `*_skeleton.fbx` before running skinning for highest quality.)*
3. **Merge into Original Mesh (`merge.sh`):**
   ```bash
   bash launch/inference/merge.sh --source results/giraffe_skin.fbx --target examples/giraffe.glb --output results/giraffe_rigged.glb
   ```

## CLI Tool Usage (`tools/unirig_tool.py`)

Use the workspace wrapper to verify your local environment, generate a validated 3-stage execution plan, or run stages via `bash` (Git Bash / WSL on Windows):

```powershell
python tools/unirig_tool.py doctor --json
python tools/unirig_tool.py plan --input examples/giraffe.glb --out-dir exports/unirig/giraffe --seed 42 --json
python tools/unirig_tool.py run --stage all --input examples/giraffe.glb --out-dir exports/unirig/giraffe --dry-run --json
```

## Pitfalls

- **Never merge `*_skeleton.fbx` expecting skin weights:** Merging the skeleton-only FBX yields a rig with zero vertex weights. Always pass `*_skin.fbx` to `merge.sh --source`.
- **Inspect skeleton before skinning:** Missing tail, wing, or finger bones in stage 1 significantly degrade Bone-Point Cross Attention weights in stage 2; try varying `--seed` or editing the skeleton FBX first.
- **Windows execution:** `launch/inference/*.sh` requires `bash` (Git Bash or WSL2) with the `UniRig` conda/venv active; never overwrite unrelated system Python environments or secrets.
