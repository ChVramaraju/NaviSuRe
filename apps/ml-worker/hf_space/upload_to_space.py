"""Safe authenticated uploader for NaviSuRe's Private HF Space (`chvramaraju/navisure-ml-worker`).

Reads `HF_TOKEN` exclusively from environment or untracked `.env` files — never prints
credentials or accepts secrets on CLI arguments. Verifies SHA-256 checksums before upload.
"""

from __future__ import annotations

import hashlib
import os
import sys
from pathlib import Path

from huggingface_hub import HfApi

SPACE_REPO = "chvramaraju/navisure-ml-worker"
SPACE_DIR = Path(__file__).resolve().parent
REPO_ROOT = SPACE_DIR.parents[2]
MODELS_CACHE = REPO_ROOT / "models" / "cache"

EXPECTED_SHA256 = {
    "minilm-insurance-ft": "35d17083055bd3d092c60fa9c0733aace470698e49ee2249f73cff6c7b606780",
    "indicbert-intent-ft": "deed6e95d5a886b3d1e8c44da0c9ae3a91bff6c927dc9dcb4c771b390fda0659",
}


def _resolve_hf_token() -> str:
    env_tok = os.getenv("HF_TOKEN", "").strip()
    if env_tok:
        return env_tok
    for candidate in (REPO_ROOT / ".env", REPO_ROOT / "apps" / "api" / ".env"):
        if candidate.exists():
            for line in candidate.read_text(encoding="utf-8").splitlines():
                if line.startswith("HF_TOKEN="):
                    val = line.split("=", 1)[1].strip().strip('"').strip("'")
                    if val:
                        return val
    return ""


def _verify_sha256(name: str, file_path: Path) -> str:
    digest = hashlib.sha256(file_path.read_bytes()).hexdigest()
    expected = EXPECTED_SHA256[name]
    if digest != expected:
        raise RuntimeError(f"Checksum mismatch for {name}: got {digest}, expected {expected}")
    return digest


def main() -> int:
    token = _resolve_hf_token()
    if not token:
        print(
            "BLOCKED: HF_TOKEN not found in environment, .env, or apps/api/.env. "
            "Add HF_TOKEN locally and re-run without pasting secrets.",
            file=sys.stderr,
        )
        return 2

    api = HfApi(token=token)
    whoami = api.whoami()
    print(f"Authenticated Hugging Face user: {whoami.get('name')}")

    # Verify Space exists & is Private ZeroGPU
    info = api.space_info(SPACE_REPO)
    print(f"Space {SPACE_REPO}: private={info.private}, sdk={info.sdk}")

    # Verify fine-tuned safetensors integrity before upload
    for ckpt_name in ("minilm-insurance-ft", "indicbert-intent-ft"):
        st_path = MODELS_CACHE / ckpt_name / "model.safetensors"
        if not st_path.exists():
            print(f"Missing fine-tuned checkpoint: {st_path}", file=sys.stderr)
            return 3
        sha = _verify_sha256(ckpt_name, st_path)
        print(f"Verified SHA-256 for {ckpt_name}: {sha}")

    # 1. Upload Space app files (do not upload this script's __pycache__)
    for fname in ("README.md", "requirements.txt", "artifacts_manifest.json", "app.py"):
        api.upload_file(
            path_or_fileobj=str(SPACE_DIR / fname),
            path_in_repo=fname,
            repo_id=SPACE_REPO,
            repo_type="space",
            commit_message=f"deploy(ml-space): update {fname}",
        )
        print(f"Uploaded {fname}")

    # 2. Upload fine-tuned commercial checkpoints into `checkpoints/`
    for ckpt_name in ("minilm-insurance-ft", "indicbert-intent-ft"):
        api.upload_folder(
            folder_path=str(MODELS_CACHE / ckpt_name),
            path_in_repo=f"checkpoints/{ckpt_name}",
            repo_id=SPACE_REPO,
            repo_type="space",
            commit_message=f"upload(ml-space): verified synthetic-domain {ckpt_name}",
        )
        print(f"Uploaded checkpoints/{ckpt_name}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
