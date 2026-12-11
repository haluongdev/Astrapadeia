"""Embedding đa ngữ (hỗ trợ tiếng Việt).
Hỗ trợ 2 chế độ:
1) Local SentenceTransformer (`intfloat/multilingual-e5-base`) nếu đã cài `sentence-transformers` và EMBED_PROVIDER=local.
2) API-key lightweight (`gemini-embedding-001` / `text-embedding-004`) qua HTTPS khi chưa cài PyTorch/sentence-transformers hoặc đặt EMBED_PROVIDER=gemini.
"""
import os
from typing import List
import requests

_PROVIDER = os.getenv("EMBED_PROVIDER", "auto").strip().lower()
_LOCAL_MODEL = os.getenv("EMBED_MODEL", "intfloat/multilingual-e5-base")
_GEMINI_EMBED_MODEL = os.getenv("GEMINI_EMBED_MODEL", "gemini-embedding-001")

def _has_sentence_transformers() -> bool:
    try:
        import sentence_transformers  # noqa: F401
        return True
    except ImportError:
        return False

def _use_gemini_api() -> bool:
    if _PROVIDER == "gemini":
        return True
    if _PROVIDER == "local":
        return False
    # auto: prefer local if installed, else Gemini API when key exists
    if _has_sentence_transformers():
        return False
    return bool(os.getenv("GEMINI_API_KEY") or os.getenv("LLM_API_KEY"))

MODEL_NAME = _GEMINI_EMBED_MODEL if _use_gemini_api() else _LOCAL_MODEL
_model = None


def _get():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer
        _model = SentenceTransformer(_LOCAL_MODEL)
    return _model


def _embed_via_gemini(texts: List[str], is_query: bool) -> List[List[float]]:
    api_key = (os.getenv("GEMINI_API_KEY") or os.getenv("LLM_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY chưa được cấu hình cho embedding API")
    task_type = "RETRIEVAL_QUERY" if is_query else "RETRIEVAL_DOCUMENT"
    out: List[List[float]] = []
    for model_name in (_GEMINI_EMBED_MODEL, "gemini-embedding-001"):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:embedContent?key={api_key}"
        vecs: List[List[float]] = []
        failed = False
        for t in texts:
            resp = requests.post(
                url,
                json={"model": f"models/{model_name}", "content": {"parts": [{"text": t[:8000]}]}, "taskType": task_type},
                timeout=20,
            )
            if resp.status_code == 200:
                vals = resp.json().get("embedding", {}).get("values")
                if isinstance(vals, list) and vals:
                    vecs.append([float(x) for x in vals])
                    continue
            failed = True
            break
        if not failed and len(vecs) == len(texts):
            return vecs
        out = vecs
    if len(out) == len(texts):
        return out
    raise RuntimeError("Không gọi được Gemini Embedding API")


def embed_texts(texts: List[str], is_query: bool = True) -> List[List[float]]:
    if _use_gemini_api():
        return _embed_via_gemini(texts, is_query=is_query)
    prefix = "query: " if is_query else "passage: "
    vecs = _get().encode([prefix + t for t in texts], normalize_embeddings=True, show_progress_bar=False)
    return vecs.tolist()


class _FallbackSentenceEmbedder:
    """Adapter cung cap giao dien .encode() giong SentenceTransformer khi dung Gemini API hoac fallback nhe."""

    def encode(self, sentences, batch_size: int = 64, show_progress_bar: bool = False, normalize_embeddings: bool = True):
        import hashlib
        import numpy as np

        items = [str(s) for s in sentences]
        if not items:
            return np.zeros((0, 64), dtype=np.float32)

        try:
            if _use_gemini_api():
                all_vecs: List[List[float]] = []
                for start in range(0, len(items), max(1, min(batch_size, 32))):
                    all_vecs.extend(_embed_via_gemini(items[start:start + max(1, min(batch_size, 32))], is_query=False))
                mat = np.asarray(all_vecs, dtype=np.float32)
                if normalize_embeddings and mat.size:
                    norms = np.linalg.norm(mat, axis=1, keepdims=True)
                    mat = np.divide(mat, np.maximum(norms, 1e-12))
                return mat
        except Exception:
            pass

        # Deterministic lightweight character-trigram projection fallback when offline
        dim = 128
        mat = np.zeros((len(items), dim), dtype=np.float32)
        for row_idx, txt in enumerate(items):
            low = txt.lower()
            grams = [low[i:i + 3] for i in range(max(1, len(low) - 2))]
            for g in grams:
                h = int.from_bytes(hashlib.blake2b(g.encode("utf-8"), digest_size=4).digest(), "little")
                mat[row_idx, h % dim] += 1.0
            norm = np.linalg.norm(mat[row_idx])
            if norm > 0:
                mat[row_idx] /= norm
        return mat


_sentence_embedders = {}


def get_sentence_embedder(local_model_name: str):
    """Tra ve SentenceTransformer local neu da cai va EMBED_PROVIDER != gemini, nguoc lai dung adapter nhe."""
    if _PROVIDER != "gemini" and _has_sentence_transformers():
        if local_model_name not in _sentence_embedders:
            from sentence_transformers import SentenceTransformer
            _sentence_embedders[local_model_name] = SentenceTransformer(local_model_name)
        return _sentence_embedders[local_model_name]
    if "_fallback" not in _sentence_embedders:
        _sentence_embedders["_fallback"] = _FallbackSentenceEmbedder()
    return _sentence_embedders["_fallback"]
