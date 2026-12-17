# NaviSuRe ML Model Registry

These six models are mandatory integration targets; listing does not imply downloaded, fine-tuned, evaluated or deployed.

| Model | Purpose | Initial plan |
|---|---|---|
| sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 | Multilingual semantic retrieval | Integrate/evaluate; prioritize domain adaptation |
| BAAI/bge-reranker-base | Policy/product reranking | Integrate pretrained; benchmark |
| facebook/bart-large-mnli | Evidence support/contradiction | Integrate pretrained; calibrate/evaluate |
| google/flan-t5-base | Structured transformation/summarization | Integrate pretrained; evaluate |
| impira/layoutlm-document-qa | Commercial document layout & 2D bounding-box field extraction (`MIT`) | Commercial replacement for `microsoft/layoutlmv3-base` (`cc-by-nc-sa-4.0` blocked) |
| ai4bharat/IndicBERTv2-MLM-only | Indic-language understanding | Adapt with suitable labelled data |

Pin revisions/dependencies; verify license/model card; document dataset provenance/consent; separate train/validation/test; record baselines, metrics, error analysis, calibration, language/subgroup slices, model card, artifact checksum and rollback. Synthetic data validates pipelines only, not real-world performance.
