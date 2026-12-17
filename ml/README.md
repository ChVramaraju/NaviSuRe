# Machine Learning Constellation (`ml/`)

Reproducible fine-tuning, OOD generalization benchmarking, and commercial license registry for all 6 NaviSuRe Hugging Face models.

- `registry/model_manifest.json` — Revision-pinned catalog confirming commercial Apache-2.0 / MIT licensing and explicit non-commercial `microsoft/layoutlmv3-base` block.
- `datasets/synthetic_domain_corpus.py` — Labeled synthetic multilingual intent & semantic insurance training/validation/test corpora.
- `training/` — Reproducible CPU fine-tuning scripts (`finetune_indicbert_intent.py`, `finetune_minilm_semantic.py`).
- `evaluation/` & `evaluation/reports/` — Held-out & OOD evaluation scripts and JSON evidence (`indicbert_eval_report.json`: val `1.0`, test `0.9167`; `minilm_eval_report.json`: test `0.8333`; `generalization_and_agent_eval_report.json`).
