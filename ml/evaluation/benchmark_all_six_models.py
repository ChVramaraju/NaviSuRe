"""Pretrained inference benchmark & license governance check across the remaining 4 HF models."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import torch
from transformers import (
    AutoModelForDocumentQuestionAnswering,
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


def benchmark_layout_document_qa() -> dict[str, object]:
    """Run real MIT-licensed LayoutLM Document QA inference on synthetic bounding-box policy tokens."""
    model_id = "impira/layoutlm-document-qa"
    rev = "beed3c4d02d86017ebca5bd0fdf210046b907aa6"
    tok = AutoTokenizer.from_pretrained(model_id, revision=rev, local_files_only=True)
    mdl = AutoModelForDocumentQuestionAnswering.from_pretrained(
        model_id, revision=rev, local_files_only=True
    )
    mdl.eval()
    words = [
        "Grace", "Period", ":", "30", "days", "from", "premium", "due", "date.",
        "Sum", "Assured", ":", "INR", "2,00,00,000", "under", "Pure", "Term.",
    ]
    boxes = [[50 + (i % 5) * 160, 100 + (i // 5) * 60, 180 + (i % 5) * 160, 140 + (i // 5) * 60] for i in range(len(words))]
    question = "What is the grace period?"
    q_ids = tok.encode(question, add_special_tokens=False)
    enc = tok(words, is_split_into_words=True, add_special_tokens=False)
    w_ids = enc.word_ids()
    input_ids = [tok.cls_token_id] + q_ids + [tok.sep_token_id] + enc["input_ids"] + [tok.sep_token_id]
    bbox_arr = (
        [[0, 0, 0, 0]] * (1 + len(q_ids) + 1)
        + [boxes[w] if w is not None else [0, 0, 0, 0] for w in w_ids]
        + [[0, 0, 0, 0]]
    )
    ids_t = torch.tensor([input_ids], dtype=torch.long)
    bbox_t = torch.tensor([bbox_arr], dtype=torch.long)
    mask_t = torch.ones_like(ids_t)
    t0 = time.perf_counter()
    with torch.no_grad():
        out = mdl(input_ids=ids_t, bbox=bbox_t, attention_mask=mask_t)
    ms = round((time.perf_counter() - t0) * 1000, 1)
    q_offset = 1 + len(q_ids) + 1
    ctx_end = q_offset + len(enc["input_ids"])
    s_probs = torch.softmax(out.start_logits[0], dim=-1)
    e_probs = torch.softmax(out.end_logits[0], dim=-1)
    s_idx = int(torch.argmax(s_probs[q_offset:ctx_end]).item()) + q_offset
    e_idx = int(torch.argmax(e_probs[s_idx:ctx_end]).item()) + s_idx
    answer = tok.decode(input_ids[s_idx : e_idx + 1], skip_special_tokens=True).strip()
    conf = round(float(s_probs[s_idx].item() * e_probs[e_idx].item()), 4)
    return {
        "model_id": model_id,
        "revision_pin": rev,
        "license": "mit",
        "commercial_ok": True,
        "architectures": mdl.config.architectures,
        "latency_ms": ms,
        "sample_question": question,
        "sample_answer": answer,
        "confidence": conf,
        "superseded_blocked_model": {
            "model_id": "microsoft/layoutlmv3-base",
            "license": "cc-by-nc-sa-4.0",
            "governance_status": "replaced_commercial_blocked_nc_license",
        },
    }


def main() -> int:
    results = {
        "bge_reranker": benchmark_bge_reranker(),
        "bart_large_mnli": benchmark_bart_mnli(),
        "flan_t5_base": benchmark_flan_t5(),
        "layoutlm_document_qa": benchmark_layout_document_qa(),
        "dataset_provenance": "synthetic_pipeline_only",
    }
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
