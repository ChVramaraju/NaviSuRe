# PolicyLens Document Intelligence (`document-intelligence/`)

Python extraction, OCR, chunking, and claim-evidence provenance package (`navisure_docintel`, `parser.py`).

- Extracts digital PDF text via `pymupdf` / `pypdf`, scanned pages via `rapidocr-onnxruntime`, plus `.docx` and plain-text documents.
- Emits deterministic page/section provenance spans and SHA-256 checksums so verbatim clauses remain cleanly separated from AI explanations and ambiguous claims escalate to human review.
