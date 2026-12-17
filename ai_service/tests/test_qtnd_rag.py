"""Tests against a private disposable PostgreSQL instance, with no external calls."""
import os
import unittest
import uuid
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import parse_qs, urlsplit

url = urlsplit(os.environ.get('DATABASE_URL', ''))
if (os.environ.get('QTND_G5_DISPOSABLE') != 'yes' or url.hostname
        or not url.path.endswith('_test') or not parse_qs(url.query).get('host', [''])[0].startswith('/')):
    raise unittest.SkipTest('Requires disposable Unix-socket PostgreSQL')

from fastapi import HTTPException
from sqlalchemy import text
from app.core.db import SessionLocal
from app.ingest.indexer import IndexRequest, index_document
from app.rag import rag_service, vector_store


class RagGenerationTest(unittest.TestCase):
    def test_hot_cache_cold_retrieval_and_reapproval(self):
        doc = 'rag-test-' + str(uuid.uuid4())
        query = 'pioneer'
        with SessionLocal.begin() as db:
            self.assertIsNone(db.execute(text('SELECT inet_server_addr()')).scalar_one())
            db.execute(text("INSERT INTO tai_lieu_tri_thuc(ma_tai_lieu,ten_tai_lieu,noi_dung,trang_thai,da_duyet) VALUES(:m,'Test provenance','Pioneer corpus','approved',true)"), {'m':doc})
            db.execute(text("""INSERT INTO tai_lieu_tri_thuc_doan(ma_tai_lieu,thu_tu_doan,noi_dung_doan,embedding,embedding_model,ts_vector)
                VALUES(:m,0,'pioneer corpus',CAST('[1,0]' AS jsonb),:model,to_tsvector('simple','pioneer corpus'))"""), {'m':doc,'model':vector_store.MODEL_NAME})
        hits = vector_store.search_similar_chunks([1,0])
        self.assertEqual(hits[0]['rag_version'], 1)
        self.assertEqual(hits[0]['ma_tai_lieu'], doc)
        self.assertEqual(vector_store.keyword_search(query)[0]['ma_tai_lieu'], doc)
        self.assertEqual(len(vector_store.get_document_chunks(doc)), 1)
        # Seed a warm cache entry with a provenance row from the real vector store; no LLM mock.
        key = rag_service._cache_key(query,{"allow_external":False,"top_k":3},False)
        rag_service._cache_set(key, {'answer':'warm fixture answer','used_chunks':hits})
        self.assertEqual(rag_service.answer_question_detailed(query,allow_external=False)['answer'],'warm fixture answer')
        with SessionLocal.begin() as db:
            db.execute(text("UPDATE tai_lieu_tri_thuc SET trang_thai='revoked',da_duyet=false WHERE ma_tai_lieu=:m"), {'m':doc})
        with ThreadPoolExecutor(max_workers=4) as pool:
            results=list(pool.map(lambda _: rag_service.answer_question_detailed(query,allow_external=False), range(8)))
        self.assertTrue(all(r['used_chunks']==[] and r['answer']!='warm fixture answer' for r in results))
        self.assertEqual(vector_store.search_similar_chunks([1,0]), [])
        self.assertEqual(vector_store.keyword_search(query), [])
        self.assertEqual(vector_store.get_document_chunks(doc), [])
        with SessionLocal.begin() as db:
            db.execute(text("UPDATE tai_lieu_tri_thuc SET trang_thai='approved',da_duyet=true WHERE ma_tai_lieu=:m"), {'m':doc})
        self.assertEqual(vector_store.current_chunks(hits), [])
        self.assertEqual(vector_store.keyword_search(query), [])

    def test_embedding_runtime_failure_and_retry_preserve_generation(self):
        doc='rag-error-'+str(uuid.uuid4())
        with SessionLocal.begin() as db:
            db.execute(text("INSERT INTO tai_lieu_tri_thuc(ma_tai_lieu,ten_tai_lieu,noi_dung) VALUES(:m,'Test indexing','A substantial text to create an actual indexing job with no configured embedding model.')"), {'m':doc})
        ids=[]
        for _ in range(2):
            with self.assertRaises(HTTPException) as error:
                index_document(IndexRequest(ma_tai_lieu=doc))
            self.assertEqual(error.exception.status_code, 503)
            with SessionLocal() as db:
                state, job, ver=db.execute(text('SELECT rag_job_state,rag_job_id,rag_version FROM tai_lieu_tri_thuc WHERE ma_tai_lieu=:m'),{'m':doc}).one()
                self.assertEqual((state, ver),('failed',1))
                self.assertEqual(db.execute(text('SELECT count(*) FROM tai_lieu_tri_thuc_doan WHERE ma_tai_lieu=:m'),{'m':doc}).scalar_one(),0)
                ids.append(job)
        self.assertNotEqual(*ids)
