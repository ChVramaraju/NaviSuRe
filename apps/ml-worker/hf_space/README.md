---
title: NaviSuRe ML Worker
emoji: 🛡️
colorFrom: purple
colorTo: yellow
sdk: gradio
sdk_version: 5.49.1
app_file: app.py
pinned: false
hardware: zerogpu
---

# NaviSuRe Private ML Inference Worker (Gradio + ZeroGPU)

Private Hugging Face inference runtime for NaviSuRe's six mandatory commercially-licensed models:

1. `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (Apache-2.0) + `minilm-insurance-ft` (synthetic domain adaptation, CPU, `0s` GPU quota)
2. `ai4bharat/IndicBERTv2-MLM-only` (MIT) + `indicbert-intent-ft` (synthetic 9-locale domain intent head, CPU, `0s` GPU quota)
3. `BAAI/bge-reranker-base` (MIT, post-filter reranking, `@spaces.GPU(duration=5)`)
4. `facebook/bart-large-mnli` (MIT, PolicyLens claim entailment/contradiction NLI, `@spaces.GPU(duration=8)`)
5. `google/flan-t5-base` (Apache-2.0, clause plain-language summarization, `@spaces.GPU(duration=10)`)
6. `impira/layoutlm-document-qa` (MIT, 2D bounding-box document QA replacing blocked `cc-by-nc-sa-4.0` `layoutlmv3-base`, `@spaces.GPU(duration=10)`)
