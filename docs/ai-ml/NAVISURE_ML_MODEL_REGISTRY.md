# NaviSuRe ML Model Registry

All six models below are mandatory integration targets. Presence in this registry does not mean downloaded, fine-tuned, evaluated, or deployed.

| Model | Intended use | Initial plan |
|---|---|---|
| sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 | Multilingual semantic embeddings and retrieval | Integrate/evaluate; prioritize insurance-domain adaptation |
| BAAI/bge-reranker-base | Rerank retrieved product/policy passages | Integrate pretrained; benchmark |
| facebook/bart-large-mnli | Evidence support/contradiction/insufficient-evidence classification | Integrate pretrained; calibrate and evaluate |
| google/flan-t5-base | Structured text transformation and summarization support | Integrate pretrained; evaluate |
| microsoft/layoutlmv3-base | Document layout, section, and field understanding | Prioritize domain fine-tuning if labelled data supports it |
| ai4bharat/IndicBERTv2-MLM-only | Indic-language understanding/classification | Prioritize task adaptation with suitable labelled data |

## Reproducibility requirements
Pin model revision and dependencies; verify license/model card; document dataset provenance and consent; maintain train/validation/test separation; record baselines, metrics, error analysis, calibration, subgroup/language performance, model card, artifact checksum, and rollback version.

## Training priorities
1. MiniLM: multilingual insurance semantic matching.
2. LayoutLMv3: policy section/field classification.
3. IndicBERTv2: Indian-language insurance intent classification.
4. Evaluate remaining models pretrained first; fine-tune only when evidence and data justify it.

Synthetic data may validate pipeline behavior but must not be used to claim real-world accuracy or market performance.
