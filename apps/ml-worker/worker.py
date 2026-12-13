"""NaviSuRe ML Worker: 384-d SentenceTransformer embeddings + pgvector indexing & model sync."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from sentence_transformers import SentenceTransformer

DEFAULT_FT_PATH = Path(__file__).resolve().parents[2] / "models" / "cache" / "minilm-insurance-ft"
MODEL_ID = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"


@lru_cache(maxsize=1)
def get_embedding_model() -> SentenceTransformer:
    if DEFAULT_FT_PATH.exists():
        return SentenceTransformer(str(DEFAULT_FT_PATH), device="cpu")
    return SentenceTransformer(MODEL_ID, device="cpu")


def embed_texts_384(texts: list[str]) -> list[list[float]]:
    if not texts:
        return []
    model = get_embedding_model()
    vecs = model.encode(texts, normalize_embeddings=True)
    return [[round(float(x), 6) for x in row] for row in vecs]


if __name__ == "__main__":
    sample = embed_texts_384(["Term life death benefit protection gap"])
    print({"embedding_dim": len(sample[0]), "device": os.getenv("ML_DEVICE", "cpu")})
