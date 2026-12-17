"""Reproducible fine-tuning & evaluation for MiniLM-L12 multilingual insurance embeddings (Apache 2.0)."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
from sentence_transformers import InputExample, SentenceTransformer, losses
from torch.utils.data import DataLoader

ROOT = Path(__file__).resolve().parents[2]
MODEL_ID = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
REVISION_PIN = "e8f8c211226b894fcb81acc59f3b34ba3efd5f42"
OUTPUT_DIR = ROOT / "models" / "cache" / "minilm-insurance-ft"
REPORT_PATH = ROOT / "ml" / "evaluation" / "reports" / "minilm_eval_report.json"


def _eval_pair_accuracy(
    model: SentenceTransformer, pairs: list[tuple[str, str, float]]
) -> dict[str, float]:
    texts_a = [p[0] for p in pairs]
    texts_b = [p[1] for p in pairs]
    labels = [p[2] for p in pairs]
    emb_a = model.encode(texts_a, normalize_embeddings=True)
    emb_b = model.encode(texts_b, normalize_embeddings=True)
    sims = np.sum(emb_a * emb_b, axis=1)
    preds = [1 if s >= 0.45 else 0 for s in sims]
    truth = [1 if y >= 0.5 else 0 for y in labels]
    acc = sum(int(p == t) for p, t in zip(preds, truth, strict=True)) / len(truth)
    pos_mean = float(np.mean([s for s, t in zip(sims, truth, strict=True) if t == 1]))
    neg_mean = float(np.mean([s for s, t in zip(sims, truth, strict=True) if t == 0]))
    return {
        "binary_accuracy": round(acc, 4),
        "positive_cosine_mean": round(pos_mean, 4),
        "negative_cosine_mean": round(neg_mean, 4),
        "margin": round(pos_mean - neg_mean, 4),
    }


def run_minilm_finetune(*, epochs: int = 3) -> dict[str, object]:
    if str(ROOT) not in sys.path:
        sys.path.insert(0, str(ROOT))
    from ml.datasets.synthetic_domain_corpus import (
        SEMANTIC_TEST_PAIRS,
        SEMANTIC_TRAIN_PAIRS,
        SEMANTIC_VAL_PAIRS,
    )

    base_model = SentenceTransformer(MODEL_ID, revision=REVISION_PIN, device="cpu")
    val_before = _eval_pair_accuracy(base_model, SEMANTIC_VAL_PAIRS)
    test_before = _eval_pair_accuracy(base_model, SEMANTIC_TEST_PAIRS)

    train_examples = [
        InputExample(texts=[a, b], label=score) for a, b, score in SEMANTIC_TRAIN_PAIRS
    ]
    loader = DataLoader(train_examples, shuffle=True, batch_size=4)
    train_loss = losses.CosineSimilarityLoss(model=base_model)

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    base_model.fit(
        train_objectives=[(loader, train_loss)],
        epochs=epochs,
        warmup_steps=2,
        output_path=str(OUTPUT_DIR),
        show_progress_bar=False,
    )

    ft_model = SentenceTransformer(str(OUTPUT_DIR), device="cpu")
    val_after = _eval_pair_accuracy(ft_model, SEMANTIC_VAL_PAIRS)
    test_after = _eval_pair_accuracy(ft_model, SEMANTIC_TEST_PAIRS)

    report = {
        "model_id": MODEL_ID,
        "revision_pin": REVISION_PIN,
        "license": "apache-2.0",
        "dataset_provenance": "synthetic_domain_curated_only",
        "splits": {
            "train_count": len(SEMANTIC_TRAIN_PAIRS),
            "val_count": len(SEMANTIC_VAL_PAIRS),
            "test_count": len(SEMANTIC_TEST_PAIRS),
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
    print(json.dumps(run_minilm_finetune(), indent=2))
