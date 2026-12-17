"""Out-of-distribution (OOD) generalization & 6-specialist evaluation across all NaviSuRe AI/ML targets."""

from __future__ import annotations

import gc
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
import torch
from huggingface_hub import snapshot_download
from sentence_transformers import SentenceTransformer
from sklearn.metrics import accuracy_score, f1_score
from transformers import (
    AutoModelForDocumentQuestionAnswering,
    AutoModelForSeq2SeqLM,
    AutoModelForSequenceClassification,
    AutoTokenizer,
)

ROOT = Path(__file__).resolve().parents[2]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

REPORT_PATH = ROOT / "ml" / "evaluation" / "reports" / "generalization_and_agent_eval_report.json"

# Unseen held-out OOD queries across phrasing & Indic languages (distinct from training pairs)
OOD_SEMANTIC_PAIRS: list[tuple[str, str, int]] = [
    (
        "What happens to family cover if an employee quits their job?",
        "Group employer cover terminates upon separation from employment.",
        1,
    ),
    (
        "Can house property value reduce the required term cover?",
        "Illiquid home equity cannot substitute liquid financial assets in gap calculations.",
        1,
    ),
    (
        "परिवार की आय सुरक्षा के लिए कितना टर्म कवर आवश्यक है?",
        "Income replacement calculation to determine adequate pure term cover.",
        1,
    ),
    (
        "Does pure term insurance reimburse hospital room bills?",
        "Pure term life insurance covers mortality risk, not inpatient medical bills.",
        0,
    ),
    (
        "कुटुंब संरक्षण निधीसाठी बचत मोजणे",
        "Evaluating liquid savings while measuring household life protection needs.",
        1,
    ),
    (
        "Comprehensive motor collision scratch repair policy",
        "Term life mortality protection claim payout to nominee.",
        0,
    ),
]

OOD_INTENT_SAMPLES: list[tuple[str, str]] = [
    ("Add my spouse income and home EMI liability details", "financial_discovery"),
    ("Run stress test if salary drops 40 percent in FutureShield", "life_cover_affordability"),
    ("Compare eligible pure term insurance plans with clear exclusions", "insurance_discovery"),
    ("Check whether waiting period applies on page 4 clause", "policy_auditor"),
    ("सरल भाषा में जीवन बीमा सुरक्षा अंतर समझाइए", "customer_advisory"),
    ("Schedule consultation slot with verified insurance advisor", "appointment_followup"),
]

OOD_RERANK_CASES: list[tuple[str, str, str]] = [
    (
        "suicide waiting period exclusion duration",
        "Death due to suicide within 12 months of risk commencement limits payout to 80% premiums.",
        "Annual policy renewal notice delivered by email or SMS.",
    ),
    (
        "accidental total disability waiver benefit",
        "Premium waiver applies on verified accidental permanent total disability rider.",
        "Customer nomination update form submitted during annual review.",
    ),
]

OOD_NLI_CASES: list[tuple[str, str, str]] = [
    (
        "Death due to suicide within first 12 months is excluded except 80 percent of premiums paid.",
        "Full death sum assured is paid unconditionally if suicide occurs in month 4.",
        "contradicted",
    ),
    (
        "The grace period for annual mode premium payment is 30 days from due date.",
        "Policyholders receive thirty days grace after the annual premium due date.",
        "supported",
    ),
    (
        "Policy schedule lists age at entry as 32 years and base term as 25 years.",
        "The policyholder has zero dependents residing in Bengaluru.",
        "unknown_requires_review",
    ),
]

OOD_SPECIALIST_CASES: list[tuple[str, str, str]] = [
    ("Guide me through collecting dependent and loan info", "customer_advisor", "financial_discovery"),
    ("Calculate my HLV and Needs Approach protection gap", "customer_advisor", "life_cover_affordability"),
    ("Which life plans match my income and age rules?", "customer_advisor", "insurance_discovery"),
    ("Verify suicide exclusion clause on page 2", "policylens", "policy_auditor"),
    ("Explain my DPDP consent rights cleanly", "customer_advisor", "customer_advisory"),
    ("Book a slot with a verified advisor", "customer_advisor", "appointment_followup"),
]


def _cosine_eval(model: SentenceTransformer, pairs: list[tuple[str, str, int]]) -> dict[str, float]:
    pos_scores: list[float] = []
    neg_scores: list[float] = []
    correct = 0
    for q, p, label in pairs:
        emb = model.encode([q, p], normalize_embeddings=True)
        sim = float(np.dot(emb[0], emb[1]))
        if label == 1:
            pos_scores.append(sim)
            if sim >= 0.45:
                correct += 1
        else:
            neg_scores.append(sim)
            if sim < 0.45:
                correct += 1
    p_mean = float(np.mean(pos_scores))
    n_mean = float(np.mean(neg_scores))
    return {
        "accuracy_at_0_45": round(correct / len(pairs), 4),
        "positive_cosine_mean": round(p_mean, 4),
        "negative_cosine_mean": round(n_mean, 4),
        "cosine_margin": round(p_mean - n_mean, 4),
    }


def main() -> None:
    os.environ.setdefault("HF_HUB_OFFLINE", "1")
    offline = os.getenv("HF_HUB_OFFLINE", "1") == "1"

    def _local(repo_id: str) -> str:
        snap_root = (
            Path.home()
            / ".cache"
            / "huggingface"
            / "hub"
            / f"models--{repo_id.replace('/', '--')}"
            / "snapshots"
        )
        if snap_root.exists():
            dirs = sorted([d for d in snap_root.iterdir() if d.is_dir()])
            if dirs:
                return str(dirs[-1])
        return snapshot_download(repo_id, local_files_only=offline)

    # 1. MiniLM OOD generalization (base vs fine-tuned)
    minilm_base = SentenceTransformer(
        _local("sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"),
        device="cpu",
    )
    minilm_ft = SentenceTransformer(
        str(ROOT / "models" / "cache" / "minilm-insurance-ft"),
        device="cpu",
    )
    minilm_ood = {
        "sample_count": len(OOD_SEMANTIC_PAIRS),
        "base": _cosine_eval(minilm_base, OOD_SEMANTIC_PAIRS),
        "finetuned": _cosine_eval(minilm_ft, OOD_SEMANTIC_PAIRS),
    }
    del minilm_base, minilm_ft
    gc.collect()

    # 2. IndicBERT OOD generalization
    from ml.datasets.synthetic_domain_corpus import INTENT_LABELS

    label_to_id = {lbl: idx for idx, lbl in enumerate(INTENT_LABELS)}
    y_true = [label_to_id[lbl] for _, lbl in OOD_INTENT_SAMPLES]

    indic_ft_dir = ROOT / "models" / "cache" / "indicbert-intent-ft"
    tok_i = AutoTokenizer.from_pretrained(str(indic_ft_dir), local_files_only=True)
    mdl_i = AutoModelForSequenceClassification.from_pretrained(str(indic_ft_dir), local_files_only=True)
    mdl_i.eval()
    with torch.no_grad():
        inp = tok_i([txt for txt, _ in OOD_INTENT_SAMPLES], padding=True, truncation=True, max_length=96, return_tensors="pt")
        preds = mdl_i(**inp).logits.argmax(dim=-1).tolist()
    indic_ood = {
        "sample_count": len(OOD_INTENT_SAMPLES),
        "accuracy": round(float(accuracy_score(y_true, preds)), 4),
        "macro_f1": round(float(f1_score(y_true, preds, average="macro", zero_division=0)), 4),
    }
    del tok_i, mdl_i
    gc.collect()

    # 3. BGE Reranker individual evaluation
    bge_path = _local("BAAI/bge-reranker-base")
    tok_r = AutoTokenizer.from_pretrained(bge_path, local_files_only=offline)
    mdl_r = AutoModelForSequenceClassification.from_pretrained(bge_path, local_files_only=offline)
    mdl_r.eval()
    rerank_hits = 0
    for q, pos, neg in OOD_RERANK_CASES:
        with torch.no_grad():
            scores = mdl_r(**tok_r([[q, pos], [q, neg]], padding=True, truncation=True, return_tensors="pt")).logits.view(-1).tolist()
        if scores[0] > scores[1]:
            rerank_hits += 1
    bge_ood = {
        "cases": len(OOD_RERANK_CASES),
        "pairwise_accuracy": round(rerank_hits / len(OOD_RERANK_CASES), 4),
    }
    del tok_r, mdl_r
    gc.collect()

    # 4. BART-Large MNLI individual evaluation
    bart_path = _local("facebook/bart-large-mnli")
    tok_n = AutoTokenizer.from_pretrained(bart_path, local_files_only=offline)
    mdl_n = AutoModelForSequenceClassification.from_pretrained(bart_path, local_files_only=offline)
    mdl_n.eval()
    nli_hits = 0
    for prem, claim, expected in OOD_NLI_CASES:
        with torch.no_grad():
            probs = torch.softmax(mdl_n(**tok_n(prem, claim, truncation=True, return_tensors="pt")).logits[0], dim=-1).tolist()
        verdict = "supported" if probs[2] >= 0.7 else ("contradicted" if probs[0] >= 0.7 else "unknown_requires_review")
        if verdict == expected:
            nli_hits += 1
    bart_ood = {
        "cases": len(OOD_NLI_CASES),
        "verdict_accuracy": round(nli_hits / len(OOD_NLI_CASES), 4),
    }
    del tok_n, mdl_n
    gc.collect()

    # 5. Flan-T5 individual summary evaluation
    t5_path = _local("google/flan-t5-base")
    tok_t = AutoTokenizer.from_pretrained(t5_path, local_files_only=offline)
    mdl_t = AutoModelForSeq2SeqLM.from_pretrained(t5_path, local_files_only=offline)
    mdl_t.eval()
    t0 = time.perf_counter()
    with torch.no_grad():
        out_ids = mdl_t.generate(
            **tok_t(
                "Summarize: Accidental death benefit requires active rider and does not waive suicide exclusion.",
                return_tensors="pt",
            ),
            max_new_tokens=40,
        )
    flan_summary = tok_t.decode(out_ids[0], skip_special_tokens=True).strip()
    flan_ood = {
        "latency_ms": round((time.perf_counter() - t0) * 1000, 1),
        "summary_non_empty": len(flan_summary) > 10,
        "sample_summary": flan_summary,
    }
    del tok_t, mdl_t
    gc.collect()

    # 6. MIT-licensed LayoutLM Document QA OOD extraction benchmark (replaces NC layoutlmv3-base)
    l_path = _local("impira/layoutlm-document-qa")
    l_tok = AutoTokenizer.from_pretrained(l_path, local_files_only=True)
    l_mdl = AutoModelForDocumentQuestionAnswering.from_pretrained(l_path, local_files_only=True)
    l_mdl.eval()
    ood_words = [
        "Waiting", "Period", "for", "Suicide", "Clause", ":", "12", "months", "from", "risk", "commencement.",
        "Free", "Look", "Window", ":", "30", "days", "for", "distance", "policies.",
    ]
    ood_boxes = [[40 + (i % 6) * 140, 80 + (i // 6) * 60, 150 + (i % 6) * 140, 120 + (i // 6) * 60] for i in range(len(ood_words))]
    ood_cases = [
        ("What is the suicide clause waiting period?", "12 months"),
        ("What is the free look window?", "30 days"),
    ]
    l_hits = 0
    l_lat: list[float] = []
    for q_text, expected_sub in ood_cases:
        q_ids = l_tok.encode(q_text, add_special_tokens=False)
        enc = l_tok(ood_words, is_split_into_words=True, add_special_tokens=False)
        w_ids = enc.word_ids()
        in_ids = [l_tok.cls_token_id] + q_ids + [l_tok.sep_token_id] + enc["input_ids"] + [l_tok.sep_token_id]
        bx = [[0, 0, 0, 0]] * (1 + len(q_ids) + 1) + [ood_boxes[w] if w is not None else [0, 0, 0, 0] for w in w_ids] + [[0, 0, 0, 0]]
        ids_t = torch.tensor([in_ids], dtype=torch.long)
        bx_t = torch.tensor([bx], dtype=torch.long)
        t0 = time.perf_counter()
        with torch.no_grad():
            l_out = l_mdl(input_ids=ids_t, bbox=bx_t, attention_mask=torch.ones_like(ids_t))
        l_lat.append((time.perf_counter() - t0) * 1000)
        q_off = 1 + len(q_ids) + 1
        c_end = q_off + len(enc["input_ids"])
        s_i = int(torch.argmax(l_out.start_logits[0, q_off:c_end]).item()) + q_off
        e_i = int(torch.argmax(l_out.end_logits[0, s_i:c_end]).item()) + s_i
        ans = l_tok.decode(in_ids[s_i : e_i + 1], skip_special_tokens=True).strip()
        if expected_sub.lower() in ans.lower():
            l_hits += 1
    layout_ood = {
        "model_id": "impira/layoutlm-document-qa",
        "license": "mit",
        "commercial_ok": True,
        "ood_samples": len(ood_cases),
        "exact_substring_accuracy": round(l_hits / len(ood_cases), 4),
        "mean_latency_ms": round(float(np.mean(l_lat)), 1),
        "superseded_model_blocked": {
            "model_id": "microsoft/layoutlmv3-base",
            "license": "cc-by-nc-sa-4.0",
            "commercial_deployment_blocked": True,
        },
    }
    del l_tok, l_mdl
    gc.collect()

    report: dict[str, object] = {
        "evaluation_scope": "out_of_distribution_generalization_all_six_models",
        "dataset_provenance": "curated_ood_benchmark_not_training_data",
        "models": {
            "minilm_l12": minilm_ood,
            "indicbert_v2": indic_ood,
            "bge_reranker_base": bge_ood,
            "bart_large_mnli": bart_ood,
            "flan_t5_base": flan_ood,
            "layoutlm_document_qa": layout_ood,
        },
    }
    if REPORT_PATH.exists():
        try:
            prev = json.loads(REPORT_PATH.read_text(encoding="utf-8"))
            if "langgraph_specialists" in prev:
                report["langgraph_specialists"] = prev["langgraph_specialists"]
        except (OSError, json.JSONDecodeError) as exc:
            print(f"Skipping previous report merge: {exc}", file=sys.stderr)
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
