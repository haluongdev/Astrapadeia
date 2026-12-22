# ==============================================================================
# run-rag-eval.ps1 — Wrapper Windows PowerShell chạy RAG Evaluation Pipeline (3.1)
# Tự động ưu tiên virtualenv `ai_service\.venv\Scripts\python.exe` nếu có.
# Mọi tham số truyền thêm sẽ chuyển thẳng vào `scripts\run-rag-eval.py`.
# ==============================================================================
$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$VenvPython = Join-Path $RootDir "ai_service\.venv\Scripts\python.exe"
$EvalScript = Join-Path $RootDir "scripts\run-rag-eval.py"

$PythonExe = if (Test-Path -LiteralPath $VenvPython -PathType Leaf) { $VenvPython } else { "python" }

Write-Host "[RAG Eval] Python: $PythonExe" -ForegroundColor Cyan
& $PythonExe $EvalScript @args
exit $LASTEXITCODE
