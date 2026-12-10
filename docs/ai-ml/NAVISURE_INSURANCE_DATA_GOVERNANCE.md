# NaviSuRe Insurance Data Governance

## Source hierarchy
Prefer official insurer policy wording, official product brochures, official insurer APIs/partner feeds, and permitted regulator/official publications. Record exact source and retrieval metadata. Search/scraping tools aid discovery and freshness monitoring; they do not make an unofficial copy authoritative.

## Evidence record
Capture publisher, source URL, document title, product/version, effective date if available, retrieval timestamp, checksum, page/section, parser/OCR version, extraction confidence, and review status.

## Document pipeline
Authorized ingestion → malware/type/size validation → text extraction and OCR → layout/section detection → structured field extraction → chunking with page/section metadata → embeddings → retrieval → reranking → claim/evidence verification → grounded explanation with citations.

## Policy truth and uncertainty
Distinguish policy wording from generated explanation. Do not infer exclusions, benefits, waiting periods, eligibility, premium, or availability without evidence. If the source is missing, stale, ambiguous, or conflicting, state the limitation and route for human review.

## External tools
Olostep may support permitted discovery/extraction/freshness checks. Crustdata is restricted to appropriate firmographic enrichment and is not a policy source. Verify terms, access rights, rate limits, and data retention before activation.

## Synthetic data
The hackathon fixtures (14 fictional products, 200 synthetic profiles, 15 synthetic advisors) must be conspicuously labelled and segregated from real/verified source data.
