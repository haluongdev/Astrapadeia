import os, secrets
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from .rag.rag import router as rag_router
from .chat.chat import router as chat_router
from .ingest.indexer import router as index_router
from .quiz.quiz_generate_router import router as quiz_generate_router
from .quiz.document_quiz import router as doc_quiz_router

app = FastAPI(title="Scholyx AI Service", version="1.0.0")   # không bật CORS: chỉ PHP backend gọi nội bộ


@app.middleware("http")
async def internal_key(req: Request, call_next):
    if req.url.path == "/health":
        return await call_next(req)
    key = os.getenv("AI_INTERNAL_KEY", "")
    if not key or not secrets.compare_digest(req.headers.get("x-internal-key", ""), key):
        return JSONResponse({"detail": "unauthorized"}, status_code=401)
    return await call_next(req)


@app.get("/health")
def health():
    return {"ok": True}


app.include_router(rag_router, prefix="/rag", tags=["RAG"])
app.include_router(chat_router, prefix="/chat", tags=["Chat"])
app.include_router(index_router, prefix="/index", tags=["Index"])
app.include_router(quiz_generate_router, prefix="/quiz", tags=["Quiz"])
app.include_router(doc_quiz_router, prefix="/quiz", tags=["Quiz"])
