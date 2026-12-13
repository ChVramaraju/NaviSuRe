"""Pretrained inference benchmark & license governance check across the remaining 4 HF models."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import torch
from transformers import (
    AutoConfig,
    AutoModelForSeq2SeqLM,
    AutoModelForSequenceClassification,
    AutoTokenizer,
)

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

REPORT_PATH = ROOT / "ml" / "evaluation" / "reports" / "pretrained_and_governance_report.json"


@torch.no_grad()
def benchmark_bge_reranker() -> dict[str, object]:
    model_id = "BAAI/bge-reranker-base"
    rev = "2cfc18c9415c912f9d8155881c133215df768a70"
    tok = AutoTokenizer.from_pretrained(model_id, revision=rev)
    mdl = AutoModelForSequenceClassification.from_pretrained(model_id, revision=rev)
    mdl.eval()
    pairs = [
        (
            "Does term insurance cover suicide in year 1?",
            "Standard 12-month suicide exclusion clause applies.",
        ),
        (
            "Does term insurance cover suicide in year 1?",
            "Eligible entry age starts at 18 years for term plan.",
        ),
    ]
    t0 = time.perf_counter()
    inputs = tok(pairs, padding=True, truncation=True, max_length=128, return_tensors="pt")
    scores = mdl(**inputs).logits.view(-1).tolist()
    ms = round((time.perf_counter() - t0) * 1000, 1)
    return {
        "model_id": model_id,
        "revision_pin": rev,
        "license": "mit",
        "latency_ms": ms,
        "positive_score": round(float(scores[0]), 4),
        "negative_score": round(float(scores[1]), 4),
        "ranking_correct": bool(scores[0] > scores[1]),
    }


@torch.no_grad()
def benchmark_bart_mnli() -> dict[str, object]:
    model_id = "facebook/bart-large-mnli"
    rev = "d7645e127eaf1aefc7862fd59a17a5aa8558b8ce"
    tok = AutoTokenizer.from_pretrained(model_id, revision=rev)
    mdl = AutoModelForSequenceClassification.from_pretrained(model_id, revision=rev)
    mdl.eval()
    premise = "Death benefit of INR 1,50,00,000 is payable to nominee upon valid claim."
    hyp_pos = "This policy pays a death benefit of INR 1,50,00,000 to the nominee."
    hyp_neg = "This policy covers international scuba diving emergencies."
    t0 = time.perf_counter()
    enc = tok(
        [premise, premise], [hyp_pos, hyp_neg], padding=True, truncation=True, return_tensors="pt"
    )
    logits = mdl(**enc).logits
    probs = torch.softmax(logits, dim=-1).tolist()
    ms = round((time.perf_counter() - t0) * 1000, 1)
    # BART-MNLI id2label: 0=contradiction, 1=neutral, 2=entailment
    return {
        "model_id": model_id,
        "revision_pin": rev,
        "license": "mit",
        "latency_ms": ms,
        "entailment_prob_supported_claim": round(float(probs[0][2]), 4),
        "entailment_prob_unsupported_claim": round(float(probs[1][2]), 4),
        "calibration_correct": bool(probs[0][2] > probs[1][2]),
    }


@torch.no_grad()
def benchmark_flan_t5() -> dict[str, object]:
    model_id = "google/flan-t5-base"
    rev = "7bcac572ce56db69c1ea7c8af255c5d7c9672fc2"
    tok = AutoTokenizer.from_pretrained(model_id, revision=rev)
    mdl = AutoModelForSeq2SeqLM.from_pretrained(model_id, revision=rev)
    mdl.eval()
    t0 = time.perf_counter()
    enc = tok(
        "Summarize cleanly in one sentence: Primary real estate is excluded from liquid cover offsets.",
        return_tensors="pt",
    )
    out_ids = mdl.generate(**enc, max_new_tokens=40)
    summary = tok.decode(out_ids[0], skip_special_tokens=True)
    ms = round((time.perf_counter() - t0) * 1000, 1)
    return {
        "model_id": model_id,
        "revision_pin": rev,
        "license": "apache-2.0",
        "latency_ms": ms,
        "generated_summary": summary,
    }


def audit_layoutlmv3_governance() -> dict[str, object]:
    model_id = "microsoft/layoutlmv3-base"
    rev = "cfbbbff0762e6aab37086fdd4739ad14fe7d5db4"
    cfg = AutoConfig.from_pretrained(model_id, revision=rev)
    return {
        "model_id": model_id,
        "revision_pin": rev,
        "license": "cc-by-nc-sa-4.0",
        "commercial_fine_tuning_allowed": False,
        "architectures": cfg.architectures,
        "governance_status": "pretrained_config_verified_commercial_blocked_nc_license",
    }


def main() -> int:
    results = {
        "bge_reranker": benchmark_bge_reranker(),
        "bart_large_mnli": benchmark_bart_mnli(),
        "flan_t5_base": benchmark_flan_t5(),
        "layoutlmv3_base": audit_layoutlmv3_governance(),
        "dataset_provenance": "synthetic_pipeline_only",
    }
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
