import React, { useEffect, useRef, useState } from "react";
import {
  Plus,
  Save,
  Trash2,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { LessonKeyPoint } from "../../types";
import { curriculumApi } from "../../services/curriculumApi";
import { InfoTooltip } from "../common/InfoTooltip";
import { RichLessonContent } from "../common/RichLessonContent";
import { MathEditorDialog } from "../math-editor/MathEditorDialog";
import { useMathEditor } from "../math-editor/useMathEditor";
import { CmsMediaPickerModal } from "../common/CmsMediaPickerModal";
import {
  isValidKeyPointImageUrl,
  normalizeKeyPointImage,
  resolveKeyPointImageUrl,
} from "./keyPointsUtils";

interface KeyPointsManagerPanelProps {
  lessonId: string;
  readOnly: boolean;
  lessonVersion?: number;
  draftItems?: LessonKeyPoint[];
  onDraftChange?: (items: LessonKeyPoint[]) => void;
  onVersionSaved?: (nextVersion: number) => void;
}

export const KeyPointsManagerPanel: React.FC<KeyPointsManagerPanelProps> = ({
  lessonId,
  readOnly,
  lessonVersion,
  draftItems,
  onDraftChange,
  onVersionSaved,
}) => {
  const [legacyLoadedId, setLoadedLessonId] = useState<string>();
  const [legacyItems, setLegacyItems] = useState<LessonKeyPoint[]>([]);
  const [currentVersion, setCurrentVersion] = useState<number | undefined>(lessonVersion);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);
  const kpTextareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const mathEditor = useMathEditor();
  const [mediaPickerIdx, setMediaPickerIdx] = useState<number | null>(null);
  const draftMode = draftItems !== undefined;
  const items = draftItems ?? legacyItems;
  const loadedLessonId = draftMode ? lessonId : legacyLoadedId;
  const setItems = (next: React.SetStateAction<LessonKeyPoint[]>) => {
    if (onDraftChange)
      onDraftChange(typeof next === "function" ? next(items) : next);
    else setLegacyItems(next);
  };

  useEffect(() => {
    setCurrentVersion(lessonVersion);
  }, [lessonVersion]);

  useEffect(() => {
    if (draftMode) return;
    let active = true;
    setLoadedLessonId(undefined);
    setItems([]);
    setStatusMsg(null);
    void curriculumApi
      .getLessonKeyPoints(lessonId)
      .then((res) => {
        if (!active) return;
        if (res.lessonId !== lessonId || !Array.isArray(res.items)) {
          throw new Error(
            "Máy chủ không trả về danh sách hợp lệ cho bài giảng này.",
          );
        }
        setItems(res.items);
        if (typeof res.version === "number") {
          setCurrentVersion(res.version);
        }
        setLoadedLessonId(lessonId);
      })
      .catch((err) => {
        if (active)
          setStatusMsg({
            type: "err",
            text:
              err instanceof Error
                ? err.message
                : "Không tải được kiến thức trọng tâm.",
          });
      });
    return () => {
      active = false;
    };
  }, [lessonId, draftMode]);

  const handleAddPoint = () => {
    const nextOrder = items.length + 1;
    setItems((prev) => [
      ...prev,
      {
        id: `${lessonId}_KP_${Date.now()}`,
        order: nextOrder,
        title: `Đầu mục kiến thức ${nextOrder}`,
        category: "khai_niem",
        content: "",
      },
    ]);
  };

  const handleUpdate = (idx: number, patch: Partial<LessonKeyPoint>) => {
    setItems((prev) =>
      prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)),
    );
  };

  const handleUpdateImage = (
    idx: number,
    field: "url" | "caption" | "sourceName" | "sourceUrl",
    value: string,
  ) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const normalized = normalizeKeyPointImage(it.image, field, value);
        if (!normalized) {
          const { image: _removed, ...rest } = it;
          return rest;
        }
        return { ...it, image: normalized };
      }),
    );
  };

  const handleClearImage = (idx: number) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const { image: _removed, ...rest } = it;
        return rest;
      }),
    );
  };

  const handleUpdateFormula = (idx: number, fIdx: number, value: string) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const list = [...(it.formulas ?? [])];
        list[fIdx] = value;
        return { ...it, formulas: list };
      }),
    );
  };

  const handleAddFormula = (idx: number) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        return { ...it, formulas: [...(it.formulas ?? []), ""] };
      }),
    );
  };

  const handleRemoveFormula = (idx: number, fIdx: number) => {
    setItems((prev) =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const nextList = (it.formulas ?? []).filter((_, j) => j !== fIdx);
        if (nextList.length === 0) {
          const { formulas: _removed, ...rest } = it;
          return rest;
        }
        return { ...it, formulas: nextList };
      }),
    );
  };

  const handleSave = async () => {
    if (readOnly || loadedLessonId !== lessonId || saving) return;
    if (items.some((item) => !item.title.trim() || !item.content.trim())) {
      setStatusMsg({
        type: "err",
        text: "Mỗi đầu mục cần có tiêu đề và nội dung trước khi lưu.",
      });
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await curriculumApi.saveLessonKeyPoints(
        lessonId,
        items,
        currentVersion,
      );
      if (res.lessonId !== lessonId || !Array.isArray(res.items)) {
        throw new Error("Không xác nhận được kết quả lưu cho bài giảng này.");
      }
      setItems(res.items);
      if (typeof res.version === "number") {
        setCurrentVersion(res.version);
        onVersionSaved?.(res.version);
      }
      setStatusMsg({
        type: "ok",
        text: "Máy chủ đã xác nhận lưu kiến thức trọng tâm.",
      });
    } catch (err) {
      setStatusMsg({
        type: "err",
        text:
          err instanceof Error
            ? err.message
            : "Không thể lưu dữ liệu. Vui lòng kiểm tra quyền QTND và kết nối Backend.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl cosmic-card border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h4 className="text-sm sm:text-base font-bold text-white">Kiến thức trọng tâm của bài giảng</h4>
          <span className="px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 text-xs font-semibold">
            {items.length} mục
          </span>
          <InfoTooltip
            position="bottom"
            text="Thêm các đầu mục khái niệm, công thức, phương pháp, ví dụ và gắn ảnh minh họa (ghi rõ nguồn). Khi đang ở chế độ Bản nháp độc lập, các thay đổi sẽ được tự động lưu cùng bản nháp bài giảng."
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={readOnly || loadedLessonId !== lessonId || saving}
            onClick={handleAddPoint}
            className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-45 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            <span>Thêm đầu mục</span>
          </button>
          {!draftMode && (
            <button
              type="button"
              disabled={readOnly || loadedLessonId !== lessonId || saving}
              onClick={() => void handleSave()}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "Đang lưu..." : "Lưu kiến thức trọng tâm"}</span>
            </button>
          )}
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
            statusMsg.type === "ok"
              ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-200"
              : "bg-rose-500/15 border-rose-500/35 text-rose-200"
          }`}
        >
          {statusMsg.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {readOnly && (
        <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
          Chế độ chỉ xem trên bài đã xuất bản: hãy bấm <strong>“Mở / tạo bản nháp độc lập”</strong> ở thanh quy trình phía trên để chỉnh sửa kiến thức trọng tâm an toàn mà không ảnh hưởng ngay tới học sinh.
        </div>
      )}
      {loadedLessonId !== lessonId && !statusMsg && (
        <p role="status" className="text-xs text-slate-300">
          Đang tải kiến thức trọng tâm…
        </p>
      )}
      <fieldset
        disabled={readOnly || loadedLessonId !== lessonId || saving}
        className="min-w-0 space-y-3"
      >
        {items.map((kp, idx) => (
          <div
            key={kp.id}
            className="p-4 rounded-xl cosmic-card border border-white/10 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 text-xs font-bold">
                  #{idx + 1}
                </span>
                <input
                  type="text"
                  value={kp.title}
                  onChange={(e) => handleUpdate(idx, { title: e.target.value })}
                  placeholder="Tiêu đề đầu mục kiến thức..."
                  className="flex-1 px-3 py-2 rounded-lg bg-[#0b1120] border border-slate-700 text-sm font-semibold text-white"
                />
                <select
                  value={kp.category}
                  onChange={(e) =>
                    handleUpdate(idx, {
                      category: e.target.value as LessonKeyPoint["category"],
                    })
                  }
                  className="px-3 py-2 rounded-lg bg-[#0b1120] border border-slate-700 text-sm text-slate-200"
                >
                  <option value="khai_niem">Khái niệm</option>
                  <option value="cong_thuc">Công thức</option>
                  <option value="phuong_phap">Phương pháp</option>
                  <option value="vi_du">Ví dụ</option>
                  <option value="luu_y">Lưu ý</option>
                </select>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 bg-[#0b1120] border border-slate-700 rounded-lg px-2.5 py-1.5">
                  <span className="text-slate-400 whitespace-nowrap">Mốc video (giây):</span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={kp.videoTimestampSec ?? ""}
                    placeholder="—"
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      if (raw === "") {
                        handleUpdate(idx, { videoTimestampSec: undefined });
                        return;
                      }
                      const parsed = Number.parseInt(raw, 10);
                      handleUpdate(idx, {
                        videoTimestampSec: Number.isNaN(parsed) ? undefined : Math.max(0, parsed),
                      });
                    }}
                    className="w-16 bg-transparent text-white font-mono text-xs focus:outline-none"
                    aria-label="Mốc thời gian video tính bằng giây"
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      "Xóa đầu mục này khỏi danh sách đang chỉnh sửa?",
                    )
                  ) {
                    setItems((prev) => prev.filter((_, i) => i !== idx));
                  }
                }}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                title="Xóa đầu mục"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-400">
                  Nội dung chi tiết (Markdown &amp; LaTeX):
                </span>
                <button
                  type="button"
                  onClick={() =>
                    mathEditor.openForTextarea(
                      kpTextareaRefs.current[kp.id] ?? null,
                      (next) => handleUpdate(idx, { content: next }),
                    )
                  }
                  className="px-2.5 py-1 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 text-[11px] font-bold text-emerald-200 cursor-pointer"
                >
                  ∑ Công thức
                </button>
              </div>
              <textarea
                ref={(el) => {
                  kpTextareaRefs.current[kp.id] = el;
                }}
                rows={3}
                value={kp.content}
                onChange={(e) => handleUpdate(idx, { content: e.target.value })}
                placeholder="Nội dung chi tiết (hỗ trợ Markdown & công thức LaTeX $...$)..."
                className="w-full p-3 rounded-lg bg-[#0b1120] border border-slate-700 text-sm text-slate-100 leading-relaxed"
              />
              {kp.content.trim() && (
                <div className="p-3 rounded-lg bg-[#0b1120] border border-slate-800 text-sm">
                  <div className="text-xs font-medium text-slate-400 mb-1.5">
                    Xem trước KaTeX:
                  </div>
                  <RichLessonContent content={kp.content} />
                </div>
              )}
            </div>

            {/* Danh sách công thức cốt lõi (formulas[]) đồng bộ với bảng tổng hợp công thức phía học sinh */}
            <div className="p-3.5 rounded-lg bg-[#0b1120] border border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-emerald-300">
                  Công thức cốt lõi (tùy chọn — hiển thị ở Sổ công thức học sinh)
                </span>
                <button
                  type="button"
                  onClick={() => handleAddFormula(idx)}
                  className="px-2.5 py-1 rounded-md bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-[11px] font-semibold text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Thêm công thức</span>
                </button>
              </div>
              {(kp.formulas ?? []).length > 0 && (
                <div className="space-y-1.5">
                  {(kp.formulas ?? []).map((formula, fIdx) => (
                    <div key={`${kp.id}-f-${fIdx}`} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={formula}
                        onChange={(e) => handleUpdateFormula(idx, fIdx, e.target.value)}
                        placeholder="VD: $y' = 3ax^2 + 2bx + c$"
                        className="flex-1 px-3 py-1.5 rounded-lg bg-[#111827] border border-slate-700 text-xs sm:text-sm font-mono text-white"
                      />
                      <button
                        type="button"
                        onClick={() => handleRemoveFormula(idx, fIdx)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                        title="Xóa công thức"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Quản lý hình ảnh minh họa (Kho Media CMS hoặc HTTPS URL + ghi rõ nguồn) */}
            <div className="p-3.5 rounded-lg bg-[#0b1120] border border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Hình ảnh minh họa (Kho Media CMS hoặc HTTPS URL)</span>
                </div>
                <div className="flex items-center gap-2">
                  {kp.image?.url && isValidKeyPointImageUrl(kp.image.url) && (
                    <span className="text-[11px] text-emerald-400">
                      {kp.image.url.startsWith("/api/media/") ? "Kho Media CMS" : "Hợp lệ HTTPS"}
                    </span>
                  )}
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => setMediaPickerIdx(idx)}
                      className="px-2.5 py-1 rounded-md bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/40 text-[11px] font-semibold text-cyan-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ImageIcon className="w-3 h-3" />
                      <span>Chọn từ Kho Media / Tải ảnh</span>
                    </button>
                  )}
                  {kp.image && (
                    <button
                      type="button"
                      onClick={() => handleClearImage(idx)}
                      className="text-[11px] text-rose-300 hover:underline font-semibold cursor-pointer"
                    >
                      Xóa ảnh
                    </button>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={kp.image?.url || ""}
                  onChange={(e) =>
                    handleUpdateImage(idx, "url", e.target.value)
                  }
                  placeholder="Link ảnh (https://... hoặc chọn từ Kho Media CMS)"
                  className="px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs sm:text-sm text-white"
                />
                <input
                  type="text"
                  value={kp.image?.caption || ""}
                  onChange={(e) =>
                    handleUpdateImage(idx, "caption", e.target.value)
                  }
                  placeholder="Chú thích hình ảnh..."
                  className="px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs sm:text-sm text-white"
                />
                <input
                  type="text"
                  value={kp.image?.sourceName || ""}
                  onChange={(e) =>
                    handleUpdateImage(idx, "sourceName", e.target.value)
                  }
                  placeholder="Tên nguồn (VD: Kho Media CMS, Wikimedia Commons...)"
                  className="px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs sm:text-sm text-white"
                />
                <input
                  type="text"
                  value={kp.image?.sourceUrl || ""}
                  onChange={(e) =>
                    handleUpdateImage(idx, "sourceUrl", e.target.value)
                  }
                  placeholder="Link trang nguồn gốc (https://... hoặc để trống)"
                  className="px-3 py-2 rounded-lg bg-[#111827] border border-slate-700 text-xs sm:text-sm text-white"
                />
              </div>
              {(() => {
                const resolved = resolveKeyPointImageUrl(kp.image?.url);
                if (!resolved) return null;
                return (
                  <div className="pt-1 flex items-center gap-3">
                    <img
                      src={resolved}
                      alt={kp.image?.caption || kp.title}
                      referrerPolicy="no-referrer"
                      className="h-20 w-auto max-w-[180px] rounded-lg border border-slate-700 bg-white/95 p-1 object-contain"
                    />
                    <div className="text-xs text-slate-400">
                      <div className="font-medium text-slate-200">
                        {kp.image?.caption || "Chưa nhập chú thích"}
                      </div>
                      {kp.image?.sourceName && <div>Nguồn: {kp.image.sourceName}</div>}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        ))}
      </fieldset>
      <MathEditorDialog {...mathEditor.dialogProps} />
      <CmsMediaPickerModal
        open={mediaPickerIdx !== null}
        title="Chọn ảnh minh họa Kiến thức trọng tâm"
        selectedUrl={mediaPickerIdx !== null ? items[mediaPickerIdx]?.image?.url ?? "" : ""}
        onClose={() => setMediaPickerIdx(null)}
        onSelect={(sel) => {
          if (mediaPickerIdx === null) return;
          setItems((prev) =>
            prev.map((it, i) =>
              i === mediaPickerIdx
                ? {
                    ...it,
                    image: {
                      url: sel.url,
                      caption: it.image?.caption?.trim() || sel.title,
                      sourceName: it.image?.sourceName?.trim() || sel.sourceName,
                      sourceUrl: sel.url,
                    },
                  }
                : it,
            ),
          );
          setMediaPickerIdx(null);
        }}
      />
    </div>
  );
};
