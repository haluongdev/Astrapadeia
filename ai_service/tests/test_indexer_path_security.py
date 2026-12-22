"""Tests cho Bước 4: đồng bộ CMS_UPLOAD_ROOT trong indexer.py & chống path traversal / symlink escape."""
import os
from pathlib import Path
import pytest
from fastapi import HTTPException

from app.ingest import indexer


def test_indexer_reads_txt_and_csv_from_cms_upload_root_and_blocks_traversal(tmp_path, monkeypatch):
    cms_root = tmp_path / "storage" / "app" / "private" / "uploads"
    docs_dir = cms_root / "documents"
    docs_dir.mkdir(parents=True)

    secret_file = tmp_path / "secret.env"
    secret_file.write_text("SECRET_KEY=top_secret", encoding="utf-8")

    txt_file = docs_dir / "11111111-1111-1111-1111-111111111111.txt"
    txt_file.write_text("Dao động điều hòa lớp 12.", encoding="utf-8")

    csv_file = docs_dir / "22222222-2222-2222-2222-222222222222.csv"
    csv_file.write_text("mon,cong_thuc\nToan,y' = 2x\n", encoding="utf-8")

    monkeypatch.setenv("STORAGE_ROOT", str(tmp_path / "storage" / "app"))
    monkeypatch.setenv("CMS_UPLOAD_ROOT", str(cms_root))
    monkeypatch.setattr(indexer, "STORAGE_ROOT", (tmp_path / "storage" / "app").resolve())
    monkeypatch.setattr(indexer, "CMS_UPLOAD_ROOT", cms_root.resolve())

    # 1. Đọc thành công tệp .txt và .csv trong CMS_UPLOAD_ROOT/documents/
    txt_out = indexer._read_file("documents/11111111-1111-1111-1111-111111111111.txt", "txt")
    assert "Dao động điều hòa" in txt_out

    csv_out = indexer._read_file("documents/22222222-2222-2222-2222-222222222222.csv", "csv")
    assert "Toan" in csv_out and "2x" in csv_out

    # 2. Chặn triệt để path traversal & ký tự nguy hiểm
    for bad_path in (
        "../secret.env",
        "documents/../../../../secret.env",
        "/etc/passwd",
        "C:/Windows/win.ini",
        r"documents\11111111-1111-1111-1111-111111111111.txt",
        "documents/foo\x00.txt",
    ):
        with pytest.raises(HTTPException) as exc:
            indexer._resolve_safe_file_path(bad_path)
        assert exc.value.status_code == 400

    # 3. Chặn symlink escape ra ngoài CMS_UPLOAD_ROOT (nếu OS cho phép tạo symlink)
    escape_link = docs_dir / "33333333-3333-3333-3333-333333333333.txt"
    try:
        os.symlink(secret_file, escape_link)
    except OSError:
        # Windows non-admin không bật Developer Mode sẽ không tạo được symlink; vẫn đã kiểm chứng .is_relative_to trực tiếp
        return

    with pytest.raises(HTTPException) as sym_exc:
        indexer._resolve_safe_file_path("documents/33333333-3333-3333-3333-333333333333.txt")
    assert sym_exc.value.status_code == 400
