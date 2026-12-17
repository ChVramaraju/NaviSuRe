# NaviSuRe Insurance Data Governance

Prefer official insurer policy wording, official brochures, authorized insurer APIs/partner feeds and permitted official publications. Record publisher, source URL, document/product version, effective date if known, retrieval timestamp, checksum, page/section, parser/OCR version, extraction confidence and review status.

Pipeline: authorized ingestion → file validation → extraction/OCR → layout/section detection → structured fields → chunking with page/section metadata → embeddings → retrieval → reranking → claim/evidence verification → grounded explanation with citations.

Distinguish policy wording from generated explanation. Do not infer exclusions, benefits, waiting periods, eligibility, premium or availability without evidence. Missing/stale/ambiguous/conflicting sources require explicit uncertainty and human review. Olostep may support permitted discovery/freshness monitoring, not establish truth by itself. Crustdata is firmographic enrichment only. Synthetic fixtures must be isolated and labelled.
