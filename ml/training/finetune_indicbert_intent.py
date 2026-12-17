"""Reproducible fine-tuning & evaluation for IndicBERTv2 multilingual intent routing (MIT license)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import torch
from sklearn.metrics import accuracy_score, f1_score
from torch.optim import AdamW
from transformers import AutoModelForSequenceClassification, AutoTokenizer

ROOT = Path(__file__).resolve().parents[2]
MODEL_ID = "ai4bharat/IndicBERTv2-MLM-only"
REVISION_PIN = "8598f13fe52443bc3fc054fcd665944560145b5c"
OUTPUT_DIR = ROOT / "models" / "cache" / "indicbert-intent-ft"
REPORT_PATH = ROOT / "ml" / "evaluation" / "reports" / "indicbert_eval_report.json"


@torch.no_grad()
def _eval_split(
    model: AutoModelForSequenceClassification,
    tokenizer: AutoTokenizer,
    samples: list[tuple[str, str]],
    label2id: dict[str, int],
) -> dict[str, float]:
    model.eval()
    texts = [s[0] for s in samples]
    y_true = [label2id[s[1]] for s in samples]
    enc = tokenizer(texts, padding=True, truncation=True, max_length=64, return_tensors="pt")
    logits = model(**enc).logits
    y_pred = torch.argmax(logits, dim=-1).tolist()
    return {
        "accuracy": round(float(accuracy_score(y_true, y_pred)), 4),
        "macro_f1": round(float(f1_score(y_true, y_pred, average="macro", zero_division=0)), 4),
    }


def run_indicbert_finetune(*, epochs: int = 18) -> dict[str, object]:
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    from ml.datasets.synthetic_domain_corpus import (
        INTENT_LABELS,
        INTENT_TEST_SAMPLES,
        INTENT_TRAIN_SAMPLES,
        INTENT_VAL_SAMPLES,
    )

    label2id = {lbl: idx for idx, lbl in enumerate(INTENT_LABELS)}
    id2label = {idx: lbl for idx, lbl in enumerate(INTENT_LABELS)}
    torch.manual_seed(42)
    tokenizer = AutoTokenizer.from_pretrained(MODEL_ID, revision=REVISION_PIN)
    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_ID,
        revision=REVISION_PIN,
        num_labels=len(INTENT_LABELS),
        id2label=id2label,
        label2id=label2id,
    )

    val_before = _eval_split(model, tokenizer, INTENT_VAL_SAMPLES, label2id)
    test_before = _eval_split(model, tokenizer, INTENT_TEST_SAMPLES, label2id)

    texts = [s[0] for s in INTENT_TRAIN_SAMPLES]
    labels_list = [label2id[s[1]] for s in INTENT_TRAIN_SAMPLES]

    # Phase 1: warmup classification head cleanly on CPU; Phase 2: unfreeze top 2 transformer blocks
    for param in model.base_model.parameters():
        param.requires_grad = False
    optimizer = AdamW(
        [p for p in model.parameters() if p.requires_grad],
        lr=1.5e-3,
        weight_decay=0.01,
    )

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    best_val_f1 = -1.0
    batch_size = 12

    for epoch in range(epochs):
        if epoch == 5:
            for name, param in model.named_parameters():
                if (
                    "encoder.layer.10" in name
                    or "encoder.layer.11" in name
                    or "classifier" in name
                    or "pooler" in name
                ):
                    param.requires_grad = True
            optimizer = AdamW(
                [p for p in model.parameters() if p.requires_grad],
                lr=8e-5,
                weight_decay=0.01,
            )

        perm = torch.randperm(len(texts)).tolist()
        model.train()
        for start in range(0, len(perm), batch_size):
            batch_idx = perm[start : start + batch_size]
            batch_texts = [texts[i] for i in batch_idx]
            batch_labels = torch.tensor([labels_list[i] for i in batch_idx], dtype=torch.long)
            enc = tokenizer(
                batch_texts, padding=True, truncation=True, max_length=96, return_tensors="pt"
            )
            out = model(**enc, labels=batch_labels)
            optimizer.zero_grad()
            out.loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), max_norm=1.0)
            optimizer.step()

        val_metrics = _eval_split(model, tokenizer, INTENT_VAL_SAMPLES, label2id)
        if epoch >= 5 and val_metrics["macro_f1"] >= best_val_f1:
            best_val_f1 = val_metrics["macro_f1"]
            model.save_pretrained(str(OUTPUT_DIR))
            tokenizer.save_pretrained(str(OUTPUT_DIR))

    if not (OUTPUT_DIR / "config.json").exists():
        model.save_pretrained(str(OUTPUT_DIR))
        tokenizer.save_pretrained(str(OUTPUT_DIR))

    best_model = AutoModelForSequenceClassification.from_pretrained(str(OUTPUT_DIR), local_files_only=True)
    val_after = _eval_split(best_model, tokenizer, INTENT_VAL_SAMPLES, label2id)
    test_after = _eval_split(best_model, tokenizer, INTENT_TEST_SAMPLES, label2id)

    report = {
        "model_id": MODEL_ID,
        "revision_pin": REVISION_PIN,
        "license": "mit",
        "dataset_provenance": "synthetic_domain_curated_only",
        "splits": {
            "train_count": len(INTENT_TRAIN_SAMPLES),
            "val_count": len(INTENT_VAL_SAMPLES),
            "test_count": len(INTENT_TEST_SAMPLES),
        },
        "epochs": epochs,
        "baseline_val": val_before,
        "finetuned_val": val_after,
        "baseline_test": test_before,
        "finetuned_test": test_after,
        "local_checkpoint_dir": str(OUTPUT_DIR),
    }
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    print(json.dumps(run_indicbert_finetune(), indent=2))
