"""Reproducible evaluation & license compliance checker for NaviSuRe's 6 HF models."""

from __future__ import annotations

import json
from dataclasses import dataclass
from pathlib import Path

MANIFEST_PATH = Path(__file__).resolve().parents[1] / "registry" / "model_manifest.json"


@dataclass(frozen=True, slots=True)
class ModelAuditSummary:
    total_models: int
    commercial_cleared_count: int
    restricted_license_models: list[str]
    pinned_revisions_count: int
    evaluated_count: int
    deployed_count: int


def audit_model_manifest(manifest_path: Path = MANIFEST_PATH) -> ModelAuditSummary:
    data = json.loads(manifest_path.read_text(encoding="utf-8"))
    models = data["models"]
    restricted = [m["model_id"] for m in models if not m.get("commercial_ok", False)]
    pinned = sum(1 for m in models if len(str(m.get("revision_pin", ""))) == 40)
    evaluated = sum(
        1
        for m in models
        if m.get("status") in ("pretrained_evaluated", "fine_tuned_evaluated", "live")
    )
    deployed = sum(1 for m in models if m.get("status") == "live")
    return ModelAuditSummary(
        total_models=len(models),
        commercial_cleared_count=sum(1 for m in models if m.get("commercial_ok", False)),
        restricted_license_models=restricted,
        pinned_revisions_count=pinned,
        evaluated_count=evaluated,
        deployed_count=deployed,
    )
