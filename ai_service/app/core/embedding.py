"""Embedding đa ngữ (hỗ trợ tiếng Việt). Đổi model => phải lập chỉ mục lại (cột embedding_model)."""
import os
from typing import List

MODEL_NAME = os.getenv("EMBED_MODEL", "intfloat/multilingual-e5-base")
_model = None


def _get():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer
        _model = SentenceTransformer(MODEL_NAME)
    return _model


def embed_texts(texts: List[str], is_query: bool = True) -> List[List[float]]:
    prefix = "query: " if is_query else "passage: "
    vecs = _get().encode([prefix + t for t in texts], normalize_embeddings=True, show_progress_bar=False)
    return vecs.tolist()
