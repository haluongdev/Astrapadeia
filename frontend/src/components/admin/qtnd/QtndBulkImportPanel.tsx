import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { CmsCatalog } from '../../../services/lessonCmsApi';
import type { QtndBankRow, QtndImportItemResult, QtndImportResponse } from '../../../services/qtndApi';
import { btnPrimary, btnSecondary, str } from './qtndTypes';
import {
  formatFileSize,
  generateCsvTemplate,
  generateXlsxTemplateBlob,
  MAX_IMPORT_QUESTIONS,
  parseSpreadsheetRows,
  readRawSpreadsheetFile,
  type ParsedSpreadsheetQuestionRow,
  type RawSpreadsheetData,
} from './qtndSpreadsheetImport';

interface QtndBulkImportPanelProps {
  allBanks: QtndBankRow[];
  catalog: CmsCatalog | null;
  activeBankFilter?: string;
  busy: boolean;
  onRunImport: (
    rows: unknown[],
    apply: boolean,
    allowPartial: boolean,
  ) => Promise<QtndImportResponse | void>;
}

interface ServerBatchState {
  mode: 'preview' | 'apply';
  response: QtndImportResponse;
  /** Maps server item index `i` back to its 1-based Excel row number. */
  sentExcelRows: number[];
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const QtndBulkImportPanel: React.FC<QtndBulkImportPanelProps> = ({
  allBanks,
  catalog,
  activeBankFilter,
  busy,
  onRunImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [defaultBankId, setDefaultBankId] = useState<string>(activeBankFilter ?? '');
  const [defaultTopicId, setDefaultTopicId] = useState<string>('');
  const [allowPartial, setAllowPartial] = useState(false);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [rawData, setRawData] = useState<RawSpreadsheetData | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const [fileError, setFileError] = useState('');
  const [serverState, setServerState] = useState<ServerBatchState | null>(null);
  const [localRollbackMsg, setLocalRollbackMsg] = useState('');

  // Sync default bank with active toolbar filter when no file is loaded yet
  useEffect(() => {
    if (!selectedFile && activeBankFilter) {
      setDefaultBankId(activeBankFilter);
      const bank = allBanks.find((b) => b.ma_ngan_hang === activeBankFilter);
      if (bank?.ma_chu_de) {
        setDefaultTopicId(bank.ma_chu_de);
      } else {
        setDefaultTopicId('');
      }
    }
  }, [activeBankFilter, allBanks, selectedFile]);

  const selectedDefaultBank = useMemo(
    () => allBanks.find((b) => b.ma_ngan_hang === defaultBankId) ?? null,
    [allBanks, defaultBankId],
  );

  // Cascading topics filtered by chosen default bank
  const cascadingTopics = useMemo(() => {
    const topics = catalog?.topics ?? [];
    if (!selectedDefaultBank) return topics;
    return topics.filter((t) => {
      if (selectedDefaultBank.ma_mon && t.ma_mon !== selectedDefaultBank.ma_mon) return false;
      if (selectedDefaultBank.ma_chu_de && t.ma_chu_de !== selectedDefaultBank.ma_chu_de) {
        return false;
      }
      return true;
    });
  }, [catalog, selectedDefaultBank]);

  const parseResult = useMemo(() => {
    if (!rawData) return null;
    return parseSpreadsheetRows(rawData, {
      allBanks,
      catalog,
      defaults: {
        bankId: defaultBankId || undefined,
        topicId: defaultTopicId || undefined,
      },
    });
  }, [rawData, allBanks, catalog, defaultBankId, defaultTopicId]);

  const handleDefaultBankChange = (nextBankId: string) => {
    setDefaultBankId(nextBankId);
    setServerState(null);
    setLocalRollbackMsg('');

    const bank = allBanks.find((b) => b.ma_ngan_hang === nextBankId);
    if (!bank) {
      return;
    }
    if (bank.ma_chu_de) {
      setDefaultTopicId(bank.ma_chu_de);
      return;
    }
    // Reset default topic if it does not belong to the newly chosen bank's subject
    if (defaultTopicId) {
      const currentTopic = (catalog?.topics ?? []).find((t) => t.ma_chu_de === defaultTopicId);
      if (currentTopic && bank.ma_mon && currentTopic.ma_mon !== bank.ma_mon) {
        setDefaultTopicId('');
      }
    }
  };

  const handleDefaultTopicChange = (nextTopicId: string) => {
    setDefaultTopicId(nextTopicId);
    setServerState(null);
    setLocalRollbackMsg('');
  };

  const runServerValidation = async (
    rowsToValidate: ParsedSpreadsheetQuestionRow[],
    apply: boolean,
    partialFlag: boolean,
  ) => {
    const validRows = rowsToValidate.filter((r) => r.status === 'valid' && r.payload);
    if (validRows.length === 0) return;

    const payloads = validRows.map((r) => r.payload!);
    const sentExcelRows = validRows.map((r) => r.excelRowNumber);

    const res = await onRunImport(payloads, apply, partialFlag);
    if (res) {
      setServerState({
        mode: apply ? 'apply' : 'preview',
        response: res,
        sentExcelRows,
      });
    }
  };

  const processSelectedFile = async (file: File) => {
    setFileError('');
    setServerState(null);
    setLocalRollbackMsg('');
    setSelectedFile(file);
    setRawData(null);
    setReadingFile(true);

    try {
      const parsedRaw = await readRawSpreadsheetFile(file);
      setRawData(parsedRaw);

      const evaluated = parseSpreadsheetRows(parsedRaw, {
        allBanks,
        catalog,
        defaults: {
          bankId: defaultBankId || undefined,
          topicId: defaultTopicId || undefined,
        },
      });

      if (evaluated.headerError) {
        setFileError(evaluated.headerError);
        return;
      }
      if (evaluated.totalDataRows === 0) {
        setFileError(
          'Tệp không có dòng câu hỏi nào để nhập (chỉ có dòng tiêu đề hoặc các dòng trống).',
        );
        return;
      }
      if (evaluated.validCount > MAX_IMPORT_QUESTIONS) {
        setFileError(
          `Tệp có ${evaluated.validCount} câu hỏi hợp lệ, vượt quá giới hạn tối đa ${MAX_IMPORT_QUESTIONS} câu mỗi lần nhập. Vui lòng chia nhỏ tệp và thử lại.`,
        );
        return;
      }

      // Automatically run Preview on valid rows so teachers see complete validation immediately
      if (evaluated.validCount > 0) {
        await runServerValidation(evaluated.rows, false, allowPartial);
      }
    } catch (err) {
      setFileError(
        err instanceof Error
          ? err.message
          : 'Không thể đọc tệp đã chọn. Vui lòng kiểm tra lại định dạng .xlsx hoặc .csv.',
      );
    } finally {
      setReadingFile(false);
    }
  };

  const clearSelectedFile = () => {
    setSelectedFile(null);
    setRawData(null);
    setFileError('');
    setServerState(null);
    setLocalRollbackMsg('');
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDownloadXlsxTemplate = async () => {
    setFileError('');
    setDownloadingTemplate(true);
    try {
      const blob = await generateXlsxTemplateBlob({
        allBanks,
        catalog,
        defaults: {
          bankId: defaultBankId || undefined,
          topicId: defaultTopicId || undefined,
        },
      });
      triggerBlobDownload(blob, 'mau-nhap-cau-hoi-qd764.xlsx');
    } catch {
      setFileError('Không thể tạo tệp mẫu Excel (.xlsx). Vui lòng thử lại.');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    setFileError('');
    const csvText = generateCsvTemplate({
      allBanks,
      catalog,
      defaults: {
        bankId: defaultBankId || undefined,
        topicId: defaultTopicId || undefined,
      },
    });
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    triggerBlobDownload(blob, 'mau-nhap-cau-hoi-qd764.csv');
  };

  const execute = async (apply: boolean) => {
    setFileError('');
    setLocalRollbackMsg('');

    if (!selectedFile || !parseResult) {
      setFileError('Vui lòng chọn tệp Excel (.xlsx) hoặc CSV (.csv) trước khi tiếp tục.');
      return;
    }
    if (parseResult.headerError) {
      setFileError(parseResult.headerError);
      return;
    }
    if (parseResult.totalDataRows === 0) {
      setFileError('Tệp không có dòng câu hỏi nào để kiểm tra hoặc nhập.');
      return;
    }
    if (parseResult.validCount > MAX_IMPORT_QUESTIONS) {
      setFileError(
        `Tệp có ${parseResult.validCount} câu hỏi hợp lệ, vượt quá giới hạn tối đa ${MAX_IMPORT_QUESTIONS} câu mỗi lần nhập. Vui lòng chia nhỏ tệp.`,
      );
      return;
    }

    if (apply) {
      if (!allowPartial && parseResult.errorCount > 0) {
        // Atomic All-or-Nothing: never persist if any row failed client-side spreadsheet validation
        if (parseResult.validCount > 0 && !serverState) {
          await runServerValidation(parseResult.rows, false, false);
        }
        setLocalRollbackMsg(
          `Phát hiện ${parseResult.errorCount} dòng lỗi định dạng trong tệp — đã hủy toàn bộ lô nhập (Atomic All-or-Nothing). Chưa có câu hỏi nào được lưu vào cơ sở dữ liệu.`,
        );
        return;
      }

      if (parseResult.validCount === 0) {
        setFileError(
          'Không có dòng câu hỏi hợp lệ nào để lưu nháp. Vui lòng sửa các dòng báo lỗi trong tệp Excel/CSV.',
        );
        return;
      }

      await runServerValidation(parseResult.rows, true, allowPartial);
    } else {
      if (parseResult.validCount === 0) {
        setServerState(null);
        return;
      }
      await runServerValidation(parseResult.rows, false, allowPartial);
    }
  };

  // Map server results back to their exact 1-based Excel row number
  const serverItemByExcelRow = useMemo(() => {
    const map = new Map<number, QtndImportItemResult>();
    if (!serverState) return map;
    const items = serverState.response.items ?? [];
    items.forEach((it, idx) => {
      const excelRow = serverState.sentExcelRows[idx];
      if (excelRow !== undefined) {
        map.set(excelRow, it);
      }
    });
    return map;
  }, [serverState]);

  const isRolledBack = Boolean(localRollbackMsg || serverState?.response.rolledBack);

  const summaryCounts = useMemo(() => {
    if (!parseResult) {
      return { total: 0, readyOrImported: 0, imported: 0, duplicate: 0, invalid: 0, pending: 0 };
    }
    let readyOrImported = 0;
    let imported = 0;
    let duplicate = 0;
    let invalid = 0;
    let pending = 0;

    for (const row of parseResult.rows) {
      if (row.status === 'error') {
        invalid++;
        continue;
      }
      const srv = serverItemByExcelRow.get(row.excelRowNumber);
      if (!srv) {
        pending++;
      } else if (srv.state === 'imported') {
        imported++;
        readyOrImported++;
      } else if (srv.state === 'ready') {
        readyOrImported++;
      } else if (srv.state === 'duplicate') {
        duplicate++;
      } else {
        invalid++;
      }
    }

    return {
      total: parseResult.rows.length,
      readyOrImported,
      imported,
      duplicate,
      invalid,
      pending,
    };
  }, [parseResult, serverItemByExcelRow]);

  const isExcelFile = selectedFile?.name.toLowerCase().endsWith('.xlsx') ?? false;
  const actionsDisabled = busy || readingFile;

  return (
    <div className="qtnd-subsurface p-4 sm:p-5 space-y-4 border border-slate-800">
      {/* Header & Template Downloads */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Nhập câu hỏi hàng loạt từ Excel / CSV (tối đa {MAX_IMPORT_QUESTIONS} câu)</span>
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">
            Mặc định chạy chế độ <strong>Atomic (All-or-Nothing)</strong>: hủy toàn bộ lô nếu có bất
            kỳ dòng lỗi nào. Mọi câu hợp lệ được lưu dưới dạng <strong>Bản nháp (draft)</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={`${btnSecondary} inline-flex items-center gap-1.5`}
            disabled={downloadingTemplate}
            onClick={() => void handleDownloadXlsxTemplate()}
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {downloadingTemplate ? 'Đang tạo tệp Excel…' : 'Tải tệp mẫu Excel (.xlsx)'}
            </span>
          </button>

          <button
            type="button"
            className={`${btnSecondary} inline-flex items-center gap-1.5`}
            onClick={handleDownloadCsvTemplate}
          >
            <FileText className="w-3.5 h-3.5 text-cyan-400" />
            <span>Tải tệp mẫu CSV (.csv)</span>
          </button>
        </div>
      </div>

      {/* Optional Default Bank & Cascading Default Topic */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <label className="block text-xs font-semibold text-slate-300 space-y-1">
          <span>Ngân hàng mặc định (tùy chọn)</span>
          <select
            value={defaultBankId}
            onChange={(e) => handleDefaultBankChange(e.target.value)}
            aria-label="Ngân hàng mặc định khi nhập tệp"
            className="qtnd-input w-full"
            disabled={actionsDisabled}
          >
            <option value="">— Lấy theo cột &quot;Mã ngân hàng&quot; trong tệp —</option>
            {allBanks.map((b) => (
              <option key={b.ma_ngan_hang} value={b.ma_ngan_hang}>
                {b.ten_ngan_hang} ({b.ma_ngan_hang})
                {b.trang_thai === 'archived' ? ' · Lưu trữ' : ''}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-xs font-semibold text-slate-300 space-y-1">
          <span>Chủ đề mặc định (tùy chọn)</span>
          <select
            value={defaultTopicId}
            onChange={(e) => handleDefaultTopicChange(e.target.value)}
            aria-label="Chủ đề mặc định khi nhập tệp"
            className="qtnd-input w-full"
            disabled={actionsDisabled}
          >
            <option value="">— Lấy theo cột &quot;Mã chủ đề&quot; trong tệp —</option>
            {cascadingTopics.map((t) => (
              <option key={t.ma_chu_de} value={t.ma_chu_de}>
                {t.ten_chu_de} ({t.ma_chu_de})
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-[11px] text-slate-400 -mt-2">
        Nếu trong tệp Excel/CSV để trống cột <strong>Mã ngân hàng</strong> hoặc{' '}
        <strong>Mã chủ đề</strong>, hệ thống sẽ tự động áp dụng giá trị mặc định bạn chọn ở trên.
      </p>

      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) {
            void processSelectedFile(file);
          }
        }}
      />

      {/* Drag & Drop / File Picker Zone */}
      {!selectedFile ? (
        <div
          role="button"
          tabIndex={0}
          aria-label="Chọn hoặc kéo thả tệp Excel (.xlsx) hoặc CSV (.csv)"
          onClick={() => {
            if (!actionsDisabled) fileInputRef.current?.click();
          }}
          onKeyDown={(e) => {
            if (!actionsDisabled && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!actionsDisabled) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (actionsDisabled) return;
            const file = e.dataTransfer.files?.[0];
            if (file) {
              void processSelectedFile(file);
            }
          }}
          className={`rounded-xl border-2 border-dashed p-6 text-center transition cursor-pointer ${
            isDragging
              ? 'border-emerald-400 bg-emerald-950/25'
              : 'border-slate-700 bg-slate-900/40 hover:border-emerald-500/60'
          }`}
        >
          <div className="flex flex-col items-center gap-2">
            <div className="w-10 h-10 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center">
              <Upload className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="text-sm font-semibold text-white">
              Kéo thả tệp Excel (.xlsx) hoặc CSV (.csv) vào đây, hoặc bấm để chọn tệp
            </div>
            <div className="text-xs text-slate-400">
              Tối đa {MAX_IMPORT_QUESTIONS} câu hỏi hợp lệ mỗi lần nhập · Giữ nguyên công thức LaTeX{' '}
              <code className="font-mono">$...$</code> và chuẩn 3 dạng thức QĐ 764
            </div>
          </div>
        </div>
      ) : (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!actionsDisabled) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (actionsDisabled) return;
            const file = e.dataTransfer.files?.[0];
            if (file) {
              void processSelectedFile(file);
            }
          }}
          className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3 transition ${
            isDragging
              ? 'border-emerald-400 bg-emerald-950/25'
              : 'border-slate-700 bg-slate-900/45'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center shrink-0">
              {isExcelFile ? (
                <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
              ) : (
                <FileText className="w-5 h-5 text-cyan-400" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate" title={selectedFile.name}>
                {selectedFile.name}
              </div>
              <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-0.5">
                <span>Dung lượng: {formatFileSize(selectedFile.size)}</span>
                {readingFile ? (
                  <span className="text-cyan-300 font-medium">Đang đọc dữ liệu tệp…</span>
                ) : parseResult ? (
                  <>
                    <span>·</span>
                    <span>
                      Đọc được <strong className="text-white">{parseResult.totalDataRows}</strong>{' '}
                      dòng câu hỏi
                    </span>
                    {parseResult.sheetName && (
                      <>
                        <span>·</span>
                        <span>Sheet: {parseResult.sheetName}</span>
                      </>
                    )}
                    {parseResult.delimiter && (
                      <>
                        <span>·</span>
                        <span>Phân cách CSV: &quot;{parseResult.delimiter}&quot;</span>
                      </>
                    )}
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              className={`${btnSecondary} inline-flex items-center gap-1.5`}
              disabled={actionsDisabled}
              onClick={() => fileInputRef.current?.click()}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Chọn lại tệp</span>
            </button>
            <button
              type="button"
              className={`${btnSecondary} inline-flex items-center gap-1.5`}
              disabled={actionsDisabled}
              onClick={clearSelectedFile}
            >
              <Trash2 className="w-3.5 h-3.5 text-rose-400" />
              <span>Xóa tệp</span>
            </button>
          </div>
        </div>
      )}

      {/* File / Header Error Banner */}
      {fileError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 flex items-start gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{fileError}</span>
        </div>
      )}

      {/* Controls: Partial Import Checkbox + Preview / Import Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={allowPartial}
            onChange={(e) => {
              setAllowPartial(e.target.checked);
              setLocalRollbackMsg('');
            }}
            className="accent-emerald-500 cursor-pointer"
          />
          <span>Cho phép nhập một phần (bỏ qua dòng lỗi/trùng, vẫn lưu các dòng hợp lệ)</span>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={btnSecondary}
            disabled={actionsDisabled || !selectedFile}
            onClick={() => void execute(false)}
          >
            Kiểm tra từng dòng (Preview)
          </button>
          <button
            type="button"
            className={btnPrimary}
            disabled={actionsDisabled || !selectedFile}
            onClick={() => void execute(true)}
          >
            {allowPartial ? 'Nhập câu hỏi (Nháp · Một phần)' : 'Nhập câu hỏi (Nháp)'}
          </button>
        </div>
      </div>

      {/* Visual Preview & Import Results Table */}
      {parseResult && parseResult.rows.length > 0 && !parseResult.headerError && (
        <div
          role="status"
          className={`rounded-xl border p-4 space-y-3 text-sm ${
            isRolledBack
              ? 'border-rose-500/45 bg-rose-950/20'
              : summaryCounts.invalid > 0 && summaryCounts.imported === 0
                ? 'border-amber-500/40 bg-amber-950/15'
                : 'border-emerald-500/35 bg-emerald-950/15'
          }`}
        >
          {/* Top Summary Header */}
          {isRolledBack ? (
            <div className="flex items-start gap-2 text-rose-200 font-semibold text-xs sm:text-sm">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>
                {localRollbackMsg ||
                  serverState?.response.message ||
                  'Đã hủy toàn bộ lô nhập (Atomic) do phát hiện dòng dữ liệu không hợp lệ.'}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-xs uppercase">
                {summaryCounts.invalid > 0 && summaryCounts.imported === 0 ? (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {serverState?.mode === 'apply'
                    ? `Kết quả nhập câu hỏi (${summaryCounts.total} dòng)`
                    : serverState?.mode === 'preview'
                      ? `Kết quả kiểm tra từng dòng (${summaryCounts.total} dòng)`
                      : `Xem trước cấu trúc tệp (${summaryCounts.total} dòng)`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                {summaryCounts.imported > 0 && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                    Đã lưu nháp: {summaryCounts.imported}
                  </span>
                )}
                {summaryCounts.readyOrImported - summaryCounts.imported > 0 && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-semibold">
                    Hợp lệ: {summaryCounts.readyOrImported - summaryCounts.imported}
                  </span>
                )}
                {summaryCounts.pending > 0 && (
                  <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-semibold">
                    Chờ kiểm tra máy chủ: {summaryCounts.pending}
                  </span>
                )}
                {summaryCounts.duplicate > 0 && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                    Trùng: {summaryCounts.duplicate}
                  </span>
                )}
                {summaryCounts.invalid > 0 && (
                  <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-semibold">
                    Lỗi: {summaryCounts.invalid}
                  </span>
                )}
              </div>
            </div>
          )}

          {summaryCounts.pending > 0 && !busy && (
            <div className="text-xs text-cyan-300">
              Mặc định vừa thay đổi — bấm <strong>Kiểm tra từng dòng (Preview)</strong> để kiểm tra
              trùng lặp và quyền ngân hàng trên máy chủ, hoặc bấm{' '}
              <strong>Nhập câu hỏi (Nháp)</strong>.
            </div>
          )}

          {/* Row-by-row Table */}
          <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-lg border border-slate-800/70">
            <table className="qtnd-table qtnd-table-compact text-xs">
              <thead>
                <tr>
                  <th className="whitespace-nowrap">Dòng Excel</th>
                  <th className="whitespace-nowrap">Dạng thức</th>
                  <th>Đề bài rút gọn</th>
                  <th className="whitespace-nowrap">Đáp án</th>
                  <th className="whitespace-nowrap">Trạng thái</th>
                  <th>Chi tiết lỗi &amp; Cảnh báo</th>
                </tr>
              </thead>
              <tbody>
                {parseResult.rows.map((row) => {
                  const srv = serverItemByExcelRow.get(row.excelRowNumber);

                  let badgeCls = 'bg-cyan-500/20 text-cyan-300';
                  let badgeLabel = 'Chờ kiểm tra';
                  let detailPrimary = 'Đúng định dạng tệp — sẵn sàng kiểm tra với máy chủ';
                  let detailIsError = false;

                  if (row.status === 'error') {
                    badgeCls = 'bg-rose-500/20 text-rose-300';
                    badgeLabel = 'Lỗi';
                    detailIsError = true;
                  } else if (srv) {
                    const st = str(srv.state);
                    if (st === 'imported') {
                      badgeCls = 'bg-emerald-500/20 text-emerald-300';
                      badgeLabel = 'Đã lưu nháp';
                      detailPrimary = srv.id ? `Đã lưu nháp · Mã: ${srv.id}` : 'Đã lưu bản nháp';
                    } else if (st === 'ready') {
                      badgeCls = 'bg-emerald-500/20 text-emerald-300';
                      badgeLabel = isRolledBack ? 'Hợp lệ (Đã hủy)' : 'Hợp lệ';
                      detailPrimary = isRolledBack
                        ? 'Dòng hợp lệ nhưng bị hủy do lô có dòng lỗi khác (Atomic)'
                        : 'Sẵn sàng lưu bản nháp';
                    } else if (st === 'duplicate') {
                      badgeCls = 'bg-amber-500/20 text-amber-300';
                      badgeLabel = 'Trùng';
                      detailPrimary = srv.id
                        ? `Trùng câu hỏi đã tồn tại (${srv.id})`
                        : 'Trùng lặp trong hệ thống hoặc trong cùng tệp nhập';
                    } else {
                      badgeCls = 'bg-rose-500/20 text-rose-300';
                      badgeLabel = 'Lỗi';
                      detailIsError = true;
                      const srvErr =
                        str(srv.error) ||
                        str(srv.message) ||
                        (srv.errors ? Object.values(srv.errors).flat().join(' ') : '');
                      detailPrimary = srvErr || 'Dữ liệu dòng không hợp lệ trên máy chủ';
                    }
                  }

                  const allWarnings: string[] = [...row.warnings];
                  if (srv?.warning) {
                    allWarnings.push(srv.warning);
                  }

                  return (
                    <tr key={row.excelRowNumber}>
                      <td className="font-mono whitespace-nowrap font-semibold">
                        Dòng {row.excelRowNumber}
                      </td>
                      <td className="whitespace-nowrap">{row.preview.formatLabel}</td>
                      <td className="max-w-xs">
                        <div className="line-clamp-2 break-words" title={row.preview.content}>
                          {row.preview.contentShort}
                        </div>
                      </td>
                      <td className="font-mono whitespace-nowrap">{row.preview.answerDisplay}</td>
                      <td className="whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-full font-semibold ${badgeCls}`}>
                          {badgeLabel}
                        </span>
                      </td>
                      <td className="space-y-1 min-w-[220px]">
                        {row.status === 'error' ? (
                          <ul className="space-y-0.5 text-rose-200 list-disc pl-4">
                            {row.errors.map((err, i) => (
                              <li key={i}>
                                {err.columnLabel ? (
                                  <>
                                    <strong>Cột &quot;{err.columnLabel}&quot;:</strong>{' '}
                                    {err.message}
                                  </>
                                ) : (
                                  err.message
                                )}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <div className={detailIsError ? 'text-rose-200' : 'text-slate-300'}>
                            {detailPrimary}
                          </div>
                        )}
                        {allWarnings.map((w, i) => (
                          <div key={i} className="text-[11px] text-amber-300">
                            Cảnh báo: {w}
                          </div>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
