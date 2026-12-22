"""Embedding đa ngữ (hỗ trợ tiếng Việt).
Hỗ trợ 2 chế độ:
1) Local SentenceTransformer (`intfloat/multilingual-e5-base`, 768 dims) nếu đã cài `sentence-transformers` và EMBED_PROVIDER=local.
2) API-key lightweight (`gemini-embedding-001` với Matryoshka `outputDimensionality=768` + L2-normalize) qua HTTPS khi đặt EMBED_PROVIDER=gemini hoặc chưa cài PyTorch.
"""
import math
import os
import time
from typing import List
from urllib.parse import quote
import requests

_PROVIDER = os.getenv("EMBED_PROVIDER", "auto").strip().lower()
_LOCAL_MODEL = os.getenv("EMBED_MODEL", "intfloat/multilingual-e5-base")
_GEMINI_EMBED_MODEL = os.getenv("GEMINI_EMBED_MODEL", "gemini-embedding-001")
_GEMINI_EMBED_DIM = max(0, int(os.getenv("GEMINI_EMBED_DIM", "768")))
_GEMINI_BATCH_SIZE = max(1, min(100, int(os.getenv("GEMINI_EMBED_BATCH_SIZE", "64"))))

_HTTP_SESSION = requests.Session()
_ADAPTER = requests.adapters.HTTPAdapter(pool_connections=8, pool_maxsize=16)
_HTTP_SESSION.mount("https://", _ADAPTER)
_HTTP_SESSION.mount("http://", _ADAPTER)


def _l2_normalize_vec(vec: List[float]) -> List[float]:
    norm = math.sqrt(sum(x * x for x in vec))
    if norm <= 1e-12:
        return [float(x) for x in vec]
    return [float(x) / norm for x in vec]


def _l2_normalize_batch(vecs: List[List[float]]) -> List[List[float]]:
    return [_l2_normalize_vec(v) for v in vecs]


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


def _resolve_model_name() -> str:
    if _use_gemini_api():
        return f"{_GEMINI_EMBED_MODEL}:{_GEMINI_EMBED_DIM}" if _GEMINI_EMBED_DIM > 0 else _GEMINI_EMBED_MODEL
    return _LOCAL_MODEL


MODEL_NAME = _resolve_model_name()
EMBED_DIM = _GEMINI_EMBED_DIM if (_use_gemini_api() and _GEMINI_EMBED_DIM > 0) else 768
_model = None


def get_embedding_runtime_info() -> dict:
    """Trả về thông tin embedding runtime hiện hành cho Model Drift Detection & QTV dashboard."""
    using_gemini = _use_gemini_api()
    active_model = _resolve_model_name()
    if using_gemini:
        active_dim = _GEMINI_EMBED_DIM if _GEMINI_EMBED_DIM > 0 else 3072
        provider = "gemini"
    else:
        active_dim = 768
        provider = "local"
    return {
        "embedding_model": active_model,
        "embedding_dim": active_dim,
        "embed_provider": provider,
        "configured_provider": _PROVIDER,
        "local_model": _LOCAL_MODEL,
        "gemini_model": _GEMINI_EMBED_MODEL,
        "gemini_dim_override": _GEMINI_EMBED_DIM,
    }


def _get():
    global _model
    if _model is None:
        from sentence_transformers import SentenceTransformer
        _model = SentenceTransformer(_LOCAL_MODEL)
    return _model


def _build_gemini_embed_request(model_name: str, text_str: str, task_type: str, output_dim: int) -> dict:
    payload = {
        "model": f"models/{model_name}",
        "content": {"parts": [{"text": text_str[:8000]}]},
        "taskType": task_type,
    }
    if output_dim > 0:
        payload["outputDimensionality"] = output_dim
    return payload


def _parse_retry_after(resp: requests.Response, attempt: int) -> float:
    ra = (resp.headers.get("Retry-After") or "").strip()
    if ra:
        try:
            return max(1.0, min(60.0, float(ra)))
        except ValueError:
            pass
    return min(30.0, float(2.0 * (2 ** (attempt - 1))))


def _post_embed_with_retry(url: str, headers: dict, payload: dict, timeout: int = 30, max_attempts: int = 5) -> requests.Response:
    last_resp = None
    for attempt in range(1, max(1, max_attempts) + 1):
        resp = _HTTP_SESSION.post(url, headers=headers, json=payload, timeout=timeout)
        last_resp = resp
        if resp.status_code not in (429, 500, 502, 503, 504):
            return resp
        if attempt < max_attempts:
            time.sleep(_parse_retry_after(resp, attempt))
    return last_resp  # type: ignore[return-value]


def _embed_via_gemini_single(
    model_name: str,
    api_key: str,
    texts: List[str],
    task_type: str,
    output_dim: int = 0,
) -> List[List[float]]:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:embedContent?key={quote(api_key, safe='')}"
    headers = {"Content-Type": "application/json", "x-goog-api-key": api_key}
    vecs: List[List[float]] = []
    for t in texts:
        resp = _post_embed_with_retry(
            url,
            headers=headers,
            payload=_build_gemini_embed_request(model_name, t, task_type, output_dim),
            timeout=20,
        )
        if resp.status_code != 200:
            return []
        vals = resp.json().get("embedding", {}).get("values")
        if not isinstance(vals, list) or not vals:
            return []
        vecs.append([float(x) for x in vals])
    return _l2_normalize_batch(vecs) if len(vecs) == len(texts) else []


def _embed_via_gemini(texts: List[str], is_query: bool) -> List[List[float]]:
    if not texts:
        return []
    api_key = (os.getenv("GEMINI_API_KEY") or os.getenv("LLM_API_KEY") or "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY chưa được cấu hình cho embedding API")
    task_type = "RETRIEVAL_QUERY" if is_query else "RETRIEVAL_DOCUMENT"
    output_dim = max(0, int(_GEMINI_EMBED_DIM))

    candidate_models: List[str] = []
    for m in (_GEMINI_EMBED_MODEL, "gemini-embedding-001"):
        m_clean = (m or "").strip()
        if m_clean and m_clean not in candidate_models:
            candidate_models.append(m_clean)

    for model_name in candidate_models:
        batch_url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:batchEmbedContents?key={quote(api_key, safe='')}"
        headers = {"Content-Type": "application/json", "x-goog-api-key": api_key}
        vecs: List[List[float]] = []
        batch_unsupported = False
        failed = False

        for start in range(0, len(texts), _GEMINI_BATCH_SIZE):
            chunk_texts = texts[start:start + _GEMINI_BATCH_SIZE]
            payload = {
                "requests": [
                    _build_gemini_embed_request(model_name, t, task_type, output_dim)
                    for t in chunk_texts
                ]
            }
            resp = _post_embed_with_retry(batch_url, headers=headers, payload=payload, timeout=30)
            if resp.status_code == 200:
                raw_embs = resp.json().get("embeddings")
                if isinstance(raw_embs, list) and len(raw_embs) == len(chunk_texts):
                    batch_ok = True
                    for item in raw_embs:
                        vals = item.get("values") if isinstance(item, dict) else None
                        if isinstance(vals, list) and vals:
                            vecs.append([float(x) for x in vals])
                        else:
                            batch_ok = False
                            break
                    if batch_ok:
                        continue
                failed = True
                break
            if resp.status_code in (400, 404, 405, 501):
                batch_unsupported = True
                break
            failed = True
            break

        if not failed and not batch_unsupported and len(vecs) == len(texts):
            return _l2_normalize_batch(vecs)

        if batch_unsupported:
            single_vecs = _embed_via_gemini_single(model_name, api_key, texts, task_type, output_dim=output_dim)
            if len(single_vecs) == len(texts):
                return single_vecs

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
