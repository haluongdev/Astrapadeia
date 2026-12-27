import {
  compareLessonRevisions,
  revisionRequest,
  type DraftResponse,
  type LessonDraft,
  type RevisionCompareSnapshot,
  type RevisionHistoryItem,
  type RevisionEdit,
  type RevisionState,
} from "../services/lessonRevisionApi";
import type { LessonKeyPoint } from "../types";
import {
  LiveStudentLessonPreview,
  PublishedLessonPreview,
} from "./learning/PublishedLessonPreview";
import { KeyPointsManagerPanel } from "./admin/KeyPointsManagerPanel";
import { CurriculumTreePanel } from "./admin/CurriculumTreePanel";
import { CmsAuditLogPanel } from "./admin/CmsAuditLogPanel";
import { LessonRevisionDiffModal } from "./admin/LessonRevisionDiffModal";
import { CmsMediaPickerModal } from "./common/CmsMediaPickerModal";
import { evaluateSeoMetadata, slugifyVietnamese } from "../utils/seoSlugUtils";
import { resolveQuestionImageUrl } from "../utils/questionMedia";
import React, { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Archive,
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  FileUp,
  FolderOpen,
  GitCompare,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Youtube,
} from "lucide-react";
import {
  assetUrl,
  CMS_ACCEPT_ATTR,
  CMS_ACCEPTED_EXTENSIONS,
  CMS_VERCEL_DIRECT_UPLOAD_THRESHOLD_BYTES,
  formatFileSize,
  lessonCms,
  validateCmsUploadFile,
  type AssetRole,
  type CmsAsset,
  type CmsCatalog,
  type CmsLesson,
  type CmsLessonRow,
  type LessonStatus,
} from "../services/lessonCmsApi";
import {
  ApiError,
  formatApiError,
  isConflict,
} from "../services/http/apiClient";
import { useApp } from "../context/AppContext";
import { LessonAssetMedia } from "./common/LessonAssetMedia";
import { RichLessonContent } from "./common/RichLessonContent";
import { MathEditorDialog } from "./math-editor/MathEditorDialog";
import { useMathEditor } from "./math-editor/useMathEditor";

const control =
  "qtnd-input rounded-lg bg-[#0b1120] border border-slate-700 px-3 py-2 text-sm text-white placeholder-slate-400 min-w-0 focus:outline-none focus:border-emerald-500";
const button =
  "rounded-lg bg-[#0b1120] border border-slate-700 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-200 hover:border-emerald-500/60 hover:text-white disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer";
const primary =
  "rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs sm:text-sm px-4 py-2 shadow-sm disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer";
const card =
  "cosmic-card qtnd-card rounded-xl border border-slate-800 p-4 sm:p-5 space-y-3.5";

const LESSON_STATUS_LABELS: Record<LessonStatus, string> = {
  draft: "Bản nháp",
  in_review: "Chờ duyệt",
  scheduled: "Hẹn giờ xuất bản",
  published: "Đã xuất bản",
  archived: "Đã ẩn",
};

function toLessonDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const UPLOAD_STAGE_LABELS: Record<
  "uploading" | "presigning" | "transferring" | "completing",
  string
> = {
  uploading: "Đang tải tệp lên máy chủ…",
  presigning: "Đang khởi tạo đường dẫn tải trực tiếp (R2/S3)…",
  transferring: "Đang truyền tệp tới kho lưu trữ đám mây…",
  completing: "Đang xác minh SHA-256 và lưu metadata…",
};

const MARKDOWN_SNIPPETS = [
  ["Tiêu đề", "\n## ", "\n"],
  ["Đề mục", "\n### ", "\n"],
  ["Đậm", "**", "**"],
  ["Nghiêng", "*", "*"],
  ["Danh sách", "\n- Mục 1\n- Mục 2\n", ""],
  ["Đánh số", "\n1. Mục 1\n2. Mục 2\n", ""],
  ["Bảng", "\n| Cột 1 | Cột 2 |\n| --- | --- |\n| A | B |\n", ""],
  ["Công thức nội dòng", "$", "$"],
  ["Công thức khối", "\n\n$$\n", "\n$$\n\n"],
  ["Chú ý", "\n> **Chú ý:** ", "\n"],
  ["Ví dụ", "\n### Ví dụ\n", "\n"],
] as const;

function AssetForm({ onCreated }: { onCreated: (asset: CmsAsset) => void }) {
  const [mode, setMode] = useState<"upload" | "youtube">("upload");
  const [preferPresigned, setPreferPresigned] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [stageText, setStageText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const title = String(values.get("title") ?? "").trim();
    const description = String(values.get("description") ?? "");
    const file = values.get("file");

    setError("");
    setSuccess("");

    if (!title) {
      setError("Vui lòng nhập tên tài nguyên.");
      return;
    }

    if (mode === "upload") {
      if (!(file instanceof File) || !file.size) {
        setError("Vui lòng chọn tệp trước khi tải lên.");
        return;
      }
      const precheck = validateCmsUploadFile(file);
      if (!precheck.ok) {
        setError(precheck.message);
        return;
      }
    }

    setBusy(true);
    setStageText(
      mode === "youtube"
        ? "Đang kiểm tra liên kết YouTube…"
        : UPLOAD_STAGE_LABELS.uploading,
    );
    try {
      if (mode === "youtube") {
        const { asset } = await lessonCms.youtube(
          title,
          description,
          String(values.get("url") ?? "").trim(),
        );
        form.reset();
        setSelectedFile(null);
        setSuccess(`Đã thêm video YouTube "${asset.ten_tai_nguyen}".`);
        onCreated(asset);
      } else {
        const uploadFile = file as File;
        const { asset, mode: usedMode } = await lessonCms.uploadSmart(
          title,
          description,
          uploadFile,
          {
            preferPresigned,
            onStage: (s) => setStageText(UPLOAD_STAGE_LABELS[s]),
          },
        );
        form.reset();
        setSelectedFile(null);
        setSuccess(
          `Đã lưu "${asset.ten_tai_nguyen}" (${usedMode === "presigned" ? "Presigned Direct Upload" : "Multipart Upload"}, disk: ${asset.storage_disk ?? "cms_private"}).`,
        );
        onCreated(asset);
      }
    } catch (e) {
      setError(formatApiError(e, "Không thể tải tài nguyên lên."));
    } finally {
      setBusy(false);
      setStageText("");
    }
  }

  return (
    <form className={card} onSubmit={submit}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-sm text-white flex items-center gap-2">
          {mode === "youtube" ? (
            <Youtube className="w-4 h-4 text-rose-400" />
          ) : (
            <FileUp className="w-4 h-4 text-emerald-400" />
          )}
          <span>Thêm vào kho tài nguyên</span>
        </h3>
        <span className="text-[11px] text-slate-400">
          Giới hạn: Ảnh ≤ 10MB • Tài liệu ≤ 30MB • Video ≤ 200MB
        </span>
      </div>

      <fieldset disabled={busy} className="grid gap-2.5 sm:grid-cols-2">
        <select
          aria-label="Nguồn tài nguyên"
          className={control}
          value={mode}
          onChange={(e) => {
            setMode(e.target.value as "upload" | "youtube");
            setError("");
            setSuccess("");
          }}
        >
          <option value="upload">Tải tài liệu, hình ảnh hoặc video</option>
          <option value="youtube">Thêm liên kết video YouTube</option>
        </select>

        <input
          name="title"
          className={control}
          aria-label="Tên tài nguyên"
          placeholder="Tên tài nguyên (bắt buộc)"
          maxLength={200}
          required
        />

        <input
          name="description"
          className={control}
          aria-label="Mô tả tài nguyên"
          placeholder="Mô tả ngắn (không bắt buộc)"
          maxLength={4000}
        />

        {mode === "youtube" ? (
          <input
            key="youtube"
            name="url"
            type="url"
            className={control}
            aria-label="URL YouTube"
            placeholder="https://www.youtube.com/watch?v=..."
            required
          />
        ) : (
          <input
            key="upload"
            name="file"
            type="file"
            className={control}
            aria-label="Chọn file tài nguyên"
            accept={CMS_ACCEPT_ATTR}
            onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
            required
          />
        )}

        {mode === "upload" && (
          <details className="sm:col-span-2 text-xs text-slate-400">
            <summary className="cursor-pointer font-medium text-slate-300 hover:text-white">
              Tùy chọn tải lên đám mây nâng cao
            </summary>
            <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={preferPresigned}
                onChange={(e) => setPreferPresigned(e.target.checked)}
                className="accent-emerald-500"
              />
              <span>
                Ưu tiên truyền tệp trực tiếp lên kho lưu trữ đám mây (tự động bật cho tệp lớn &gt; 4 MB)
              </span>
              {selectedFile &&
                selectedFile.size > CMS_VERCEL_DIRECT_UPLOAD_THRESHOLD_BYTES && (
                  <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30 text-[11px]">
                    Tệp {formatFileSize(selectedFile.size)}: khuyến nghị bật cho tệp dung lượng lớn
                  </span>
                )}
            </label>
          </details>
        )}

        <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
          <button type="submit" className={primary}>
            {busy ? stageText || "Đang lưu…" : "Lưu tài nguyên"}
          </button>
          {selectedFile && !busy && (
            <span className="text-[11px] text-slate-400">
              Đã chọn: {selectedFile.name} ({formatFileSize(selectedFile.size)})
            </span>
          )}
        </div>
      </fieldset>

      {success && (
        <p
          role="status"
          className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3 py-2"
        >
          {success}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2"
        >
          {error}
        </p>
      )}
    </form>
  );
}

function AssetEdit({
  asset,
  refresh,
}: {
  asset: CmsAsset;
  refresh: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function runAction(fn: () => Promise<unknown>, okMessage: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      setNotice(okMessage);
      refresh();
    } catch (e) {
      if (isConflict(e) && e instanceof ApiError && e.code === "ASSET_IN_USE") {
        setError(
          "Không thể xóa: tài nguyên này đang được gắn vào bài giảng hoặc chủ đề. Hãy gỡ liên kết hoặc dùng chức năng Lưu trữ (Archive).",
        );
      } else {
        setError(formatApiError(e));
      }
    } finally {
      setBusy(false);
    }
  }

  const usedCount =
    Number(asset.lesson_count ?? 0) +
    Number(asset.topic_count ?? 0) +
    Number(asset.question_count ?? 0) +
    Number(asset.key_point_count ?? 0) +
    Number(asset.og_image_count ?? 0);
  const isArchived = asset.trang_thai === "archived";

  return (
    <div className="mt-3 pt-3 border-t border-white/10 space-y-2.5 text-xs">
      <form
        className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void runAction(
            () =>
              lessonCms.update(
                asset.id,
                String(data.get("title") ?? "").trim(),
                String(data.get("description") ?? ""),
                asset.trang_thai,
              ),
            "Đã cập nhật thông tin tài nguyên.",
          );
        }}
      >
        <input
          className={control}
          name="title"
          aria-label="Tên mới"
          defaultValue={asset.ten_tai_nguyen}
          required
          maxLength={200}
        />
        <input
          className={control}
          name="description"
          aria-label="Mô tả mới"
          defaultValue={asset.mo_ta ?? ""}
          placeholder="Mô tả tài nguyên"
          maxLength={4000}
        />
        <button type="submit" className={button} disabled={busy}>
          Cập nhật metadata
        </button>
      </form>

      <div className="flex flex-wrap items-center gap-2">
        {asset.nguon_tai_nguyen === "upload" && (
          <label className={`${button} inline-flex items-center gap-1.5`}>
            <FileUp className="w-3.5 h-3.5 text-cyan-400" />
            <span>
              {asset.loai_tai_nguyen === "video"
                ? "Thay thế video (giữ bản cũ 24h)"
                : "Thay tệp cùng loại"}
            </span>
            <input
              type="file"
              className="hidden"
              disabled={busy}
              accept={CMS_ACCEPT_ATTR}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                const check = validateCmsUploadFile(file);
                if (!check.ok) {
                  setError(check.message);
                  return;
                }
                if (check.assetType !== asset.loai_tai_nguyen) {
                  setError(
                    `Chỉ được thay bằng tệp cùng loại (${asset.loai_tai_nguyen}).`,
                  );
                  return;
                }
                const promptText =
                  asset.loai_tai_nguyen === "video"
                    ? "Thay thế video ở tất cả bài giảng đang liên kết? Phiên bản video cũ sẽ được lưu giữ 24 giờ trong hệ thống."
                    : "Thay tệp mới ở tất cả nơi đang sử dụng tài nguyên này?";
                if (window.confirm(promptText)) {
                  void runAction(
                    () => lessonCms.replace(asset.id, file),
                    asset.loai_tai_nguyen === "video"
                      ? "Đã thay video mới; bản cũ được lưu giữ 24 giờ."
                      : "Đã thay tệp mới thành công.",
                  );
                }
              }}
            />
          </label>
        )}

        {isArchived ? (
          <button
            type="button"
            className="rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 px-3 py-2 text-xs font-semibold text-emerald-200 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45"
            disabled={busy}
            onClick={() =>
              void runAction(
                () => lessonCms.restore(asset),
                "Đã khôi phục tài nguyên.",
              )
            }
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Khôi phục</span>
          </button>
        ) : (
          <button
            type="button"
            className="rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 px-3 py-2 text-xs font-semibold text-amber-200 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  "Chuyển tài nguyên sang trạng thái Lưu trữ (ẩn khỏi học sinh)?",
                )
              ) {
                void runAction(
                  () => lessonCms.archive(asset),
                  "Đã lưu trữ tài nguyên.",
                );
              }
            }}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>Lưu trữ (Archive)</span>
          </button>
        )}

        <button
          type="button"
          className="rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 px-3 py-2 text-xs font-semibold text-rose-200 inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45"
          disabled={busy || usedCount > 0}
          title={
            usedCount > 0
              ? "Đang được sử dụng — hãy gỡ liên kết trước khi xóa vĩnh viễn"
              : "Xóa vĩnh viễn"
          }
          onClick={() => {
            if (window.confirm("Xóa vĩnh viễn tài nguyên này khỏi kho?")) {
              void runAction(
                () => lessonCms.remove(asset.id),
                "Đã xóa tài nguyên.",
              );
            }
          }}
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Xóa vĩnh viễn</span>
        </button>

        {usedCount > 0 && (
          <span className="text-[11px] text-amber-300">
            Đang gắn tại {usedCount} vị trí (không thể xóa vĩnh viễn)
          </span>
        )}
      </div>

      {notice && (
        <p role="status" className="text-emerald-300">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="text-rose-300">
          {error}
        </p>
      )}
    </div>
  );
}

function AssetBrowser({
  choose,
  exclude = [],
  revision = 0,
  catalog,
  onMutated,
}: {
  choose?: (items: CmsAsset[]) => void;
  exclude?: string[];
  revision?: number;
  catalog?: CmsCatalog;
  onMutated?: () => void;
}) {
  const [filters, setFilters] = useState({
    search: "",
    type: "" as "" | "document" | "image" | "video",
    format: "",
    status: (choose ? "active" : "active") as "active" | "archived" | "all",
    uploader: "",
    from: "",
    to: "",
    lesson: "",
    topic: "",
    subject: "",
  });
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ items: CmsAsset[]; hasMore: boolean }>(
    {
      items: [],
      hasMore: false,
    },
  );
  const [selected, setSelected] = useState<Record<string, CmsAsset>>({});
  const [reload, setReload] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setError("");
    setLoading(true);
    const timer = window.setTimeout(() => {
      lessonCms
        .list({ ...filters, page }, { signal: controller.signal })
        .then(
          (data) => {
            if (active) setResult(data);
          },
          (e) => {
            if (
              active &&
              !(e instanceof DOMException && e.name === "AbortError")
            ) {
              setError(formatApiError(e));
            }
          },
        )
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [filters, page, reload, revision]);

  const setFilter = <K extends keyof typeof filters>(
    name: K,
    value: (typeof filters)[K],
  ) => {
    setFilters((v) => ({ ...v, [name]: value }));
    setPage(1);
  };

  const picked = Object.values(selected).filter((a) => !exclude.includes(a.id));

  return (
    <section className={card} aria-label="Kho tài nguyên">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-sm text-white flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-cyan-400" />
          <span>Kho tài nguyên</span>
        </h3>
        <button
          type="button"
          className={button}
          disabled={loading}
          onClick={() => setReload((n) => n + 1)}
        >
          <span className="inline-flex items-center gap-1">
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Tải lại
          </span>
        </button>
      </div>

      <div className="grid gap-2 sm:grid-cols-4">
        <input
          className={control}
          aria-label="Tìm tài nguyên"
          placeholder="Tìm theo tên tài nguyên…"
          value={filters.search}
          onChange={(e) => setFilter("search", e.target.value)}
        />
        <select
          className={control}
          aria-label="Loại tài nguyên"
          value={filters.type}
          onChange={(e) =>
            setFilter("type", e.target.value as typeof filters.type)
          }
        >
          <option value="">Mọi loại</option>
          <option value="document">Tài liệu (PDF/Office)</option>
          <option value="image">Hình ảnh</option>
          <option value="video">Video</option>
        </select>
        <select
          className={control}
          aria-label="Định dạng"
          value={filters.format}
          onChange={(e) => setFilter("format", e.target.value)}
        >
          <option value="">Mọi định dạng</option>
          {[...CMS_ACCEPTED_EXTENSIONS, "youtube"].map((f) => (
            <option key={f} value={f}>
              {f.toUpperCase()}
            </option>
          ))}
        </select>
        {!choose && (
          <select
            className={control}
            aria-label="Trạng thái tài nguyên"
            value={filters.status}
            onChange={(e) =>
              setFilter("status", e.target.value as typeof filters.status)
            }
          >
            <option value="active">Đang hoạt động</option>
            <option value="archived">Đã lưu trữ (Archived)</option>
            <option value="all">Tất cả trạng thái</option>
          </select>
        )}
      </div>

      <details className="text-xs text-slate-300">
        <summary className="cursor-pointer text-cyan-300 font-semibold">
          Bộ lọc nâng cao
        </summary>
        <div className="grid gap-2 sm:grid-cols-3 mt-2.5">
          <label className="grid gap-1">
            Người tải lên
            <select
              className={control}
              aria-label="Người tải lên"
              value={filters.uploader}
              onChange={(e) => setFilter("uploader", e.target.value)}
            >
              <option value="">Mọi người tải</option>
              {(catalog?.uploaders ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Môn học
            <select
              className={control}
              aria-label="Môn học"
              value={filters.subject}
              onChange={(e) => setFilter("subject", e.target.value)}
            >
              <option value="">Mọi môn học</option>
              {(catalog?.subjects ?? []).map((s) => (
                <option key={s.ma_mon} value={s.ma_mon}>
                  {s.ten_mon}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Chủ đề
            <select
              className={control}
              aria-label="Chủ đề"
              value={filters.topic}
              onChange={(e) => setFilter("topic", e.target.value)}
            >
              <option value="">Mọi chủ đề</option>
              {(catalog?.topics ?? []).map((t) => (
                <option key={t.ma_chu_de} value={t.ma_chu_de}>
                  {t.ten_chu_de}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Bài giảng
            <select
              className={control}
              aria-label="Bài giảng"
              value={filters.lesson}
              onChange={(e) => setFilter("lesson", e.target.value)}
            >
              <option value="">Mọi bài giảng</option>
              {(catalog?.lessons ?? []).map((l) => (
                <option key={l.ma_bai_giang} value={l.ma_bai_giang}>
                  {l.tieu_de}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Từ ngày
            <input
              className={control}
              type="date"
              aria-label="Từ ngày"
              value={filters.from}
              onChange={(e) => setFilter("from", e.target.value)}
            />
          </label>
          <label className="grid gap-1">
            Đến ngày
            <input
              className={control}
              type="date"
              aria-label="Đến ngày"
              value={filters.to}
              onChange={(e) => setFilter("to", e.target.value)}
            />
          </label>
        </div>
      </details>

      {error && (
        <p
          role="alert"
          className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-2"
        >
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-xs text-slate-400">Đang tải danh sách tài nguyên…</p>
      ) : (
        !error && (
          <>
            {!result.items.length && (
              <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-white/10 rounded-xl">
                Không tìm thấy tài nguyên phù hợp.
              </p>
            )}
            <ul className="space-y-2.5">
              {result.items.map((asset) => {
                const isArchived = asset.trang_thai === "archived";
                const usageTotal =
                  Number(asset.lesson_count ?? 0) +
                  Number(asset.topic_count ?? 0) +
                  Number(asset.question_count ?? 0) +
                  Number(asset.key_point_count ?? 0) +
                  Number(asset.og_image_count ?? 0);
                return (
                  <li
                    key={asset.id}
                    className={`rounded-xl border p-3.5 transition ${
                      isArchived
                        ? "border-amber-500/25 bg-amber-950/10"
                        : "border-white/10 bg-[#090d20]/70"
                    }`}
                  >
                    <div className="flex flex-wrap justify-between items-start gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-xs sm:text-sm text-white">
                            {asset.ten_tai_nguyen}
                          </strong>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isArchived
                                ? "bg-amber-500/20 text-amber-300 border border-amber-400/30"
                                : "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30"
                            }`}
                          >
                            {isArchived ? "Đã lưu trữ" : "Hoạt động"}
                          </span>
                          {asset.storage_disk &&
                            asset.nguon_tai_nguyen === "upload" && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-200 border border-indigo-400/25">
                                {asset.storage_disk}
                              </span>
                            )}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {asset.loai_tai_nguyen} ·{" "}
                          {asset.dinh_dang.toUpperCase()}
                          {asset.dung_luong
                            ? ` · ${formatFileSize(asset.dung_luong)}`
                            : ""}{" "}
                          · {usageTotal} nơi sử dụng
                          {asset.created_at
                            ? ` · ${new Date(asset.created_at).toLocaleDateString("vi-VN")}`
                            : ""}
                        </p>
                      </div>

                      {choose && (
                        <label className="inline-flex items-center gap-1.5 text-xs text-cyan-200 cursor-pointer">
                          <input
                            type="checkbox"
                            className="accent-emerald-500"
                            disabled={exclude.includes(asset.id) || isArchived}
                            checked={
                              !!selected[asset.id] || exclude.includes(asset.id)
                            }
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setSelected((v) => {
                                const next = { ...v };
                                if (checked) next[asset.id] = asset;
                                else delete next[asset.id];
                                return next;
                              });
                            }}
                          />
                          <span>
                            {exclude.includes(asset.id) ? "Đã gắn" : "Chọn"}
                          </span>
                        </label>
                      )}
                    </div>

                    <details className="mt-2.5">
                      <summary className="cursor-pointer text-xs font-semibold text-cyan-300 hover:text-cyan-200">
                        Chi tiết, xem trước & thao tác
                      </summary>
                      <div className="mt-2.5 space-y-2.5">
                        <p className="text-xs text-slate-300">
                          {asset.mo_ta || "Không có mô tả"} · Người tải:{" "}
                          {asset.uploader_name ?? asset.nguoi_tai_len ?? "—"}
                          {asset.checksum_sha256 ? (
                            <span className="ml-2 font-mono text-[10px] text-slate-400">
                              SHA-256: {asset.checksum_sha256.slice(0, 12)}…
                            </span>
                          ) : null}
                        </p>
                        <LessonAssetMedia
                          key={asset.updated_at ?? asset.id}
                          asset={asset}
                          compact
                        />
                        {!choose && (
                          <AssetEdit
                            key={asset.updated_at ?? asset.id}
                            asset={asset}
                            refresh={() => {
                              setReload((v) => v + 1);
                              onMutated?.();
                            }}
                          />
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </>
        )
      )}

      <div className="flex flex-wrap gap-2 items-center pt-1 text-xs">
        <button
          className={button}
          type="button"
          disabled={page === 1 || loading}
          onClick={() => setPage((v) => v - 1)}
        >
          Trang trước
        </button>
        <span className="text-slate-300">Trang {page}</span>
        <button
          type="button"
          className={button}
          disabled={!result.hasMore || loading || !!error}
          onClick={() => setPage((v) => v + 1)}
        >
          Trang sau
        </button>
        {choose && (
          <button
            className={primary}
            disabled={!picked.length}
            type="button"
            onClick={() => {
              choose(picked);
              setSelected({});
            }}
          >
            Gắn {picked.length} tài nguyên đã chọn
          </button>
        )}
      </div>
    </section>
  );
}

function AssetPicker({
  rows,
  setRows,
  insertImage,
  catalog,
}: {
  rows: CmsAsset[];
  setRows: (items: CmsAsset[]) => void;
  insertImage?: (a: CmsAsset) => void;
  catalog?: CmsCatalog;
}) {
  const [picker, setPicker] = useState(false);
  const [upload, setUpload] = useState(false);
  const [rev, setRev] = useState(0);

  const add = (items: CmsAsset[]) =>
    setRows([
      ...rows,
      ...items.filter((x) => !rows.some((a) => a.id === x.id)),
    ]);

  const move = (i: number, j: number) => {
    const copy = rows.slice();
    [copy[i], copy[j]] = [copy[j], copy[i]];
    setRows(copy);
  };

  return (
    <section className={card}>
      <h4 className="font-bold text-sm text-white">
        Tài liệu, hình ảnh và video liên kết
      </h4>
      <p className="text-xs text-slate-400">
        Tài nguyên mới được lưu ngay vào kho CMS Assets và dùng chung cho nhiều
        bài giảng/chủ đề. Liên kết sẽ có hiệu lực khi nhấn Lưu hoặc Xuất bản.
      </p>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={button}
          onClick={() => setUpload((v) => !v)}
        >
          {upload ? "Đóng form tải lên" : "Tải tệp / Thêm YouTube"}
        </button>
        <button
          type="button"
          className={button}
          onClick={() => setPicker((v) => !v)}
        >
          {picker ? "Đóng kho tài nguyên" : "Chọn từ kho tài nguyên"}
        </button>
      </div>

      {upload && (
        <AssetForm
          onCreated={(a) => {
            add([a]);
            setRev((v) => v + 1);
          }}
        />
      )}

      {picker && (
        <AssetBrowser
          catalog={catalog}
          choose={(items) => {
            add(items);
            setPicker(false);
          }}
          exclude={rows.map((x) => x.id)}
          revision={rev}
        />
      )}

      {rows.length === 0 ? (
        <p className="text-xs text-slate-400 italic">
          Chưa có tài nguyên CMS nào được gắn.
        </p>
      ) : (
        <ol className="space-y-2">
          {rows.map((a, i) => (
            <li
              key={a.id}
              className="p-3 border border-white/10 rounded-xl bg-[#090d20]/70 space-y-2"
            >
              <div className="flex flex-wrap gap-2 items-center text-xs">
                <span className="flex-1 text-white font-medium min-w-[160px]">
                  {i + 1}. {a.ten_tai_nguyen}{" "}
                  <span className="text-slate-400">
                    · {a.dinh_dang.toUpperCase()}
                  </span>
                </span>
                <select
                  className={control}
                  aria-label={`Vai trò ${a.ten_tai_nguyen}`}
                  value={a.vai_tro ?? a.loai_tai_nguyen}
                  onChange={(e) =>
                    setRows(
                      rows.map((x) =>
                        x.id === a.id
                          ? { ...x, vai_tro: e.target.value as AssetRole }
                          : x,
                      ),
                    )
                  }
                >
                  <option value={a.loai_tai_nguyen}>
                    {
                      {
                        document: "Tài liệu",
                        image: "Minh họa",
                        video: "Video",
                      }[a.loai_tai_nguyen]
                    }
                  </option>
                  <option value="attachment">Đính kèm</option>
                  {a.loai_tai_nguyen === "image" && (
                    <option
                      value="cover"
                      disabled={rows.some(
                        (x) => x.id !== a.id && x.vai_tro === "cover",
                      )}
                    >
                      Ảnh bìa
                    </option>
                  )}
                </select>
                {insertImage && a.loai_tai_nguyen === "image" && (
                  <button
                    type="button"
                    className={button}
                    onClick={() => insertImage(a)}
                  >
                    Chèn vào nội dung
                  </button>
                )}
                <button
                  type="button"
                  className={button}
                  aria-label="Đưa lên"
                  disabled={i === 0}
                  onClick={() => move(i, i - 1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className={button}
                  aria-label="Đưa xuống"
                  disabled={i === rows.length - 1}
                  onClick={() => move(i, i + 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 px-2.5 py-2 text-xs text-rose-200 cursor-pointer"
                  onClick={() => setRows(rows.filter((x) => x.id !== a.id))}
                >
                  Gỡ
                </button>
              </div>
              <details>
                <summary className="cursor-pointer text-xs text-cyan-300">
                  Xem trước
                </summary>
                <div className="mt-2">
                  <LessonAssetMedia asset={a} compact />
                </div>
              </details>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function LessonEditor({
  initial,
  initialAssets,
  catalog,
  updatedAt,
  close,
  onSaved,
  onReloadConflict,
  revision,
}: {
  initial: CmsLesson;
  initialAssets: CmsAsset[];
  catalog: CmsCatalog;
  updatedAt?: string;
  close: () => void;
  onSaved: (action?: "publish" | "cancel") => void;
  onReloadConflict: (lessonId: string) => void;
  revision?: LessonDraft;
}) {
  const [doc, setDoc] = useState(initial);
  const [assets, setAssets] = useState(initialAssets);
  const [preview, setPreview] = useState(false);
  const [publishedPreview, setPublishedPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [versionConflict, setVersionConflict] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const mathEditor = useMathEditor();
  const [points, setPoints] = useState<LessonKeyPoint[]>(
    revision?.keyPoints ?? [],
  );
  const [draftVersion, setDraftVersion] = useState(revision?.version ?? 0);
  const [revState, setRevState] = useState<RevisionState>(revision?.state ?? "draft");
  const [revScheduledAt, setRevScheduledAt] = useState<string>(
    toLessonDatetimeLocal(revision?.scheduledPublishAt ?? initial.scheduledPublishAt),
  );
  const [scheduleBoxOpen, setScheduleBoxOpen] = useState(false);
  const [ogPickerOpen, setOgPickerOpen] = useState(false);
  const [diffModalOpen, setDiffModalOpen] = useState(false);
  const [diffLoading, setDiffLoading] = useState(false);
  const [diffError, setDiffError] = useState("");
  const [diffPair, setDiffPair] = useState<{
    left: RevisionCompareSnapshot | null;
    right: RevisionCompareSnapshot | null;
  }>({ left: null, right: null });
  const [lastAutosavedAt, setLastAutosavedAt] = useState<string>("");
  const [blocked, setBlocked] = useState(false);
  const [notice, setDraftNotice] = useState("");
  const busyRef = useRef(false);
  const editorRootRef = useRef<HTMLElement | null>(null);
  const {
    id,
    title,
    content,
    subjectId,
    chapterId,
    description,
    durationMinutes,
    displayOrder,
    accessTier,
    slug,
    metaTitle,
    metaDescription,
    ogImage,
  } = doc;
  const edit: RevisionEdit = {
    document: {
      id,
      title,
      content,
      subjectId,
      chapterId,
      description,
      durationMinutes,
      displayOrder,
      accessTier,
      slug: slug?.trim() ? slug.trim().toLowerCase() : null,
      metaTitle: metaTitle?.trim() ? metaTitle.trim() : null,
      metaDescription: metaDescription?.trim() ? metaDescription.trim() : null,
      ogImage: ogImage?.trim() ? ogImage.trim() : null,
    },
    keyPoints: points,
    assetLinks: assets.map((a) => ({
      id: a.id,
      vai_tro: a.vai_tro ?? a.loai_tai_nguyen,
      ghi_chu: a.ghi_chu ?? null,
    })),
  };
  const fingerprint = JSON.stringify(edit);
  const [confirmed, setConfirmed] = useState(fingerprint);
  const dirty = fingerprint !== confirmed;
  const isScheduledLocked = Boolean(revision && revState === "scheduled");

  async function writeRevision(
    action: "save" | "publish" | "cancel" | "submit_review" | "return_draft" | "schedule",
    opts?: { scheduledPublishAt?: string },
  ) {
    if (!revision || busyRef.current || (blocked && action !== "cancel" && action !== "return_draft"))
      return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setDraftNotice("");
    try {
      let version = draftVersion;
      if (dirty && action !== "cancel" && action !== "return_draft" && revState !== "scheduled") {
        const result = await revisionRequest(id, "draft", "PUT", {
          draftId: revision.id,
          expectedVersion: version,
          ...edit,
        });
        if (
          result.draft?.id !== revision.id ||
          result.draft.version !== version + 1
        ) {
          throw new Error(
            "Không xác minh được phiên bản từ máy chủ. Hãy tải lại trước khi ghi tiếp.",
          );
        }
        version = result.draft.version;
        setDraftVersion(version);
        setRevState(result.draft.state);
        setConfirmed(fingerprint);
        const nowStr = new Date().toLocaleTimeString("vi-VN");
        setLastAutosavedAt(nowStr);
        setDraftNotice(`Máy chủ đã lưu bản nháp v${version} lúc ${nowStr}.`);
      }
      if (action === "submit_review" || action === "return_draft" || action === "schedule") {
        const path =
          action === "submit_review"
            ? "submit-review"
            : action === "return_draft"
              ? "return-draft"
              : "schedule";
        const result = await revisionRequest(id, path, "POST", {
          draftId: revision.id,
          expectedVersion: version,
          ...(action === "schedule" ? { scheduledPublishAt: opts?.scheduledPublishAt } : {}),
        });
        if (!result.draft) {
          throw new Error("Không nhận được trạng thái revision cập nhật từ máy chủ.");
        }
        setDraftVersion(result.draft.version);
        setRevState(result.draft.state);
        setRevScheduledAt(toLessonDatetimeLocal(result.draft.scheduledPublishAt));
        setScheduleBoxOpen(false);
        setDraftNotice(
          action === "submit_review"
            ? "Đã chuyển revision sang Chờ duyệt (in_review)."
            : action === "return_draft"
              ? "Đã trả revision về Bản nháp (draft) để tiếp tục chỉnh sửa."
              : "Đã hẹn giờ tự động xuất bản revision.",
        );
      } else if (action !== "save") {
        const result = await revisionRequest(
          id,
          action === "publish" ? "publish" : "draft",
          action === "publish" ? "POST" : "DELETE",
          {
            draftId: revision.id,
            expectedVersion: version,
          },
        );
        if (
          result.draft !== null ||
          (action === "publish" &&
            result.publishedVersion !== revision.baseVersion + 1)
        ) {
          throw new Error(
            "Không xác minh được kết quả. Hãy tải lại từ máy chủ.",
          );
        }
        onSaved(action);
      }
    } catch (e) {
      setError(formatApiError(e));
      const conflict =
        isConflict(e) &&
        !(e instanceof ApiError && e.code === "REVISION_ASSET_CHANGED");
      setVersionConflict(conflict);
      setBlocked(true); // Never retry automatically after uncertainty or conflict.
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function openDiffWithPublished() {
    if (!revision) return;
    setDiffModalOpen(true);
    setDiffLoading(true);
    setDiffError("");
    try {
      if (dirty && revState !== "scheduled") {
        await writeRevision("save");
      }
      const res = await compareLessonRevisions(id, "published", "draft");
      setDiffPair({ left: res.left, right: res.right });
    } catch (e) {
      setDiffError(formatApiError(e, "Không thể tải dữ liệu so sánh phiên bản."));
    } finally {
      setDiffLoading(false);
    }
  }

  useEffect(() => {
    if (!revision || !dirty || busy || blocked || revState === "scheduled") return;
    const timer = window.setTimeout(() => void writeRevision("save"), 900);
    return () => window.clearTimeout(timer);
  }, [revision, dirty, busy, blocked, revState, fingerprint]);

  useEffect(() => {
    const root = editorRootRef.current;
    if (!root) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === "s") {
        e.preventDefault();
        if (busy) return;
        if (revision) {
          if (dirty && revState !== "scheduled") void writeRevision("save");
        } else if (initial.status !== "published") {
          void save("draft");
        }
      } else if (key === "m") {
        e.preventDefault();
        if (busy || isScheduledLocked) return;
        mathEditor.openForTextarea(textarea.current, (next) =>
          field("content", next),
        );
      }
    };
    root.addEventListener("keydown", onKeyDown);
    return () => root.removeEventListener("keydown", onKeyDown);
  });

  useEffect(() => {
    if (!revision || (!dirty && !busy)) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [revision, dirty, busy]);

  const field = <K extends keyof CmsLesson>(key: K, value: CmsLesson[K]) =>
    setDoc((d) => ({ ...d, [key]: value }));

  const topics = catalog.topics.filter((t) => t.ma_mon === doc.subjectId);
  const cover = assets.find((a) => a.vai_tro === "cover");

  function insertSnippet(
    before: string,
    after: string,
    placeholder = "Nội dung",
    replace = false,
  ) {
    if (preview) {
      setPreview(false);
      field("content", doc.content + "\n" + before + placeholder + after);
      return;
    }
    const el = textarea.current;
    const start = el?.selectionStart ?? doc.content.length;
    const end = el?.selectionEnd ?? start;
    const text = replace
      ? placeholder
      : doc.content.slice(start, end) || (after ? placeholder : "");
    field(
      "content",
      doc.content.slice(0, start) +
        before +
        text +
        after +
        doc.content.slice(end),
    );
    requestAnimationFrame(() => {
      textarea.current?.focus();
      textarea.current?.setSelectionRange(
        start + before.length,
        start + before.length + text.length,
      );
    });
  }

  async function save(status: LessonStatus, scheduledPublishAt?: string | null) {
    if (status === "draft" && initial.status === "published") {
      setError(
        "Không thể lưu nháp riêng cho bài đã xuất bản. Bản học sinh không bị thay đổi.",
      );
      return;
    }
    setError("");
    setVersionConflict(false);
    if (!doc.title.trim() || !doc.chapterId) {
      setError("Vui lòng nhập tên bài giảng và chọn chủ đề.");
      return;
    }
    if (
      (status === "published" || status === "scheduled") &&
      !doc.content.trim() &&
      !assets.length
    ) {
      setError("Cần có nội dung hoặc ít nhất 1 tài nguyên trước khi xuất bản / hẹn giờ.");
      return;
    }
    setBusy(true);
    try {
      await lessonCms.save(
        {
          ...doc,
          status,
          scheduledPublishAt: status === "scheduled" ? (scheduledPublishAt ?? null) : null,
          slug: doc.slug?.trim() ? doc.slug.trim().toLowerCase() : null,
          metaTitle: doc.metaTitle?.trim() || null,
          metaDescription: doc.metaDescription?.trim() || null,
          ogImage: doc.ogImage?.trim() || null,
        },
        assets,
      );
      onSaved();
    } catch (e) {
      if (isConflict(e)) {
        setVersionConflict(true);
      }
      setError(formatApiError(e));
    } finally {
      setBusy(false);
    }
  }

  const resolveImage = (id: string) =>
    assets.some((a) => a.id === id && a.loai_tai_nguyen === "image")
      ? assetUrl(id)
      : undefined;

  return (
    <article ref={editorRootRef} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-white">
            {updatedAt
              ? `Chỉnh sửa bài giảng (${doc.id})`
              : "Tạo bài giảng mới"}
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
            {doc.version !== undefined && (
              <span className="font-mono">Phiên bản gốc: v{doc.version}</span>
            )}
            <span>
              · Phím tắt: <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">Ctrl+S</kbd> lưu nháp ·{" "}
              <kbd className="px-1 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">Ctrl+M</kbd> gõ MathLive
            </span>
            {revision && (
              <span
                className={`px-2 py-0.5 rounded-full font-semibold ${
                  busy
                    ? "bg-cyan-500/20 text-cyan-300"
                    : dirty
                      ? "bg-amber-500/20 text-amber-300"
                      : "bg-emerald-500/20 text-emerald-300"
                }`}
              >
                {busy
                  ? "Đang tự động lưu…"
                  : dirty
                    ? "Có thay đổi chưa lưu"
                    : lastAutosavedAt
                      ? `Đã tự động lưu lúc ${lastAutosavedAt}`
                      : "Đã đồng bộ máy chủ"}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          disabled={busy}
          className={button}
          onClick={() => {
            if (
              !revision ||
              !dirty ||
              window.confirm("Đóng và bỏ thay đổi chưa lưu?")
            )
              close();
          }}
        >
          Quay lại danh sách
        </button>
      </div>

      <fieldset disabled={busy} className="space-y-4">
        <section className={card}>
          <h4 className="font-bold text-sm text-white">
            Thông tin chung ·{" "}
            <span className="text-emerald-300">
              {LESSON_STATUS_LABELS[doc.status]}
            </span>
          </h4>
          <div className="grid gap-3 md:grid-cols-2 text-xs text-slate-300">
            <label className="grid gap-1">
              Tên bài giảng
              <input
                className={control}
                maxLength={250}
                value={doc.title}
                onChange={(e) => field("title", e.target.value)}
              />
            </label>
            <label className="grid gap-1">
              Mô tả ngắn
              <input
                className={control}
                maxLength={4000}
                value={doc.description ?? ""}
                onChange={(e) => field("description", e.target.value)}
              />
            </label>
            <label className="grid gap-1">
              Môn học
              <select
                className={control}
                value={doc.subjectId}
                onChange={(e) =>
                  setDoc((d) => ({
                    ...d,
                    subjectId: e.target.value,
                    chapterId: "",
                  }))
                }
              >
                <option value="">Chọn môn</option>
                {catalog.subjects.map((s) => (
                  <option key={s.ma_mon} value={s.ma_mon}>
                    {s.ten_mon}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              Chủ đề
              <select
                className={control}
                value={doc.chapterId}
                onChange={(e) => field("chapterId", e.target.value)}
              >
                <option value="">Chọn chủ đề</option>
                {topics.map((t) => (
                  <option key={t.ma_chu_de} value={t.ma_chu_de}>
                    {t.ten_chu_de}
                    {t.khoi_lop ? ` · Lớp ${t.khoi_lop}` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              Thời lượng (phút)
              <input
                className={control}
                type="number"
                min={0}
                value={doc.durationMinutes ?? ""}
                onChange={(e) =>
                  field(
                    "durationMinutes",
                    e.target.value === "" ? null : Number(e.target.value),
                  )
                }
              />
            </label>
            <label className="grid gap-1">
              Thứ tự hiển thị
              <input
                className={control}
                type="number"
                min={0}
                value={doc.displayOrder}
                onChange={(e) => field("displayOrder", Number(e.target.value))}
              />
            </label>
            <label className="grid gap-1">
              Mức truy cập (Free / VIP)
              <select
                className={control}
                value={doc.accessTier}
                onChange={(e) =>
                  field("accessTier", e.target.value as CmsLesson["accessTier"])
                }
              >
                <option value="public">Công khai (Public)</option>
                <option value="free">Cần đăng nhập (Free)</option>
                <option value="vip">Thành viên VIP/PRE</option>
              </select>
            </label>
          </div>
          {/* SEO Metadata cho bài giảng công khai */}
          <div className="pt-3 border-t border-slate-800 space-y-2.5 text-xs text-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-cyan-300 inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                SEO Metadata (Slug URL, Meta Title, Meta Description, OG Image)
              </span>
              <button
                type="button"
                className="text-[11px] text-emerald-300 hover:underline font-semibold cursor-pointer"
                onClick={() => field("slug", slugifyVietnamese(doc.title))}
              >
                Tự sinh slug từ tên bài giảng
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="grid gap-1">
                <span>Slug thân thiện URL (duy nhất)</span>
                <input
                  className={control}
                  placeholder="khao-sat-su-bien-thien-va-ve-do-thi-ham-so"
                  value={doc.slug ?? ""}
                  onChange={(e) => field("slug", e.target.value.toLowerCase())}
                />
              </label>
              <label className="grid gap-1">
                <span>Meta Title ({(doc.metaTitle ?? "").length}/70 khuyến nghị)</span>
                <input
                  className={control}
                  maxLength={160}
                  placeholder="Tiêu đề hiển thị trên Google..."
                  value={doc.metaTitle ?? ""}
                  onChange={(e) => field("metaTitle", e.target.value)}
                />
              </label>
              <label className="grid gap-1 md:col-span-2">
                <span>Meta Description ({(doc.metaDescription ?? "").length}/160 khuyến nghị)</span>
                <textarea
                  rows={2}
                  maxLength={320}
                  className={control}
                  placeholder="Mô tả ngắn gọn chuẩn SEO (80–160 ký tự)..."
                  value={doc.metaDescription ?? ""}
                  onChange={(e) => field("metaDescription", e.target.value)}
                />
              </label>
              <div className="md:col-span-2 flex flex-wrap items-center gap-2">
                <input
                  className={`${control} flex-1 min-w-[200px]`}
                  placeholder="Ảnh đại diện OG Image (/api/media/cms-images/... hoặc https://...)"
                  value={doc.ogImage ?? ""}
                  onChange={(e) => field("ogImage", e.target.value)}
                />
                <button
                  type="button"
                  className={`${button} inline-flex items-center gap-1.5`}
                  onClick={() => setOgPickerOpen(true)}
                >
                  <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Chọn OG Image từ Kho Media</span>
                </button>
                {resolveQuestionImageUrl(doc.ogImage) && (
                  <img
                    src={resolveQuestionImageUrl(doc.ogImage)!}
                    alt="Xem trước OG Image"
                    className="h-9 w-16 rounded border border-slate-700 object-cover bg-slate-900"
                  />
                )}
              </div>
            </div>
            {(() => {
              const seo = evaluateSeoMetadata({
                slug: doc.slug,
                metaTitle: doc.metaTitle,
                metaDescription: doc.metaDescription,
                fallbackTitle: doc.title,
              });
              return (
                <div className="space-y-1.5">
                  <div className="rounded-lg bg-[#070b18] border border-slate-800 p-2.5 text-[11px] space-y-0.5">
                    <div className="text-emerald-400 font-mono truncate">
                      https://scholyx.edu.vn/bai-giang/{doc.slug?.trim() || doc.id}
                    </div>
                    <div className="text-sky-300 font-semibold truncate">
                      {doc.metaTitle?.trim() || doc.title || "Tiêu đề bài giảng"}
                    </div>
                    <div className="text-slate-400 line-clamp-2">
                      {doc.metaDescription?.trim() || doc.description?.trim() || "Mô tả bài giảng sẽ hiển thị tại đây trên công cụ tìm kiếm."}
                    </div>
                  </div>
                  {seo.errors.map((err, i) => (
                    <div key={`se-${i}`} className="text-[11px] text-rose-300">{err}</div>
                  ))}
                  {seo.warnings.map((w, i) => (
                    <div key={`sw-${i}`} className="text-[11px] text-amber-300">{w}</div>
                  ))}
                </div>
              );
            })()}
          </div>

          {updatedAt && (
            <p className="text-[11px] text-slate-400">
              Cập nhật: {new Date(updatedAt).toLocaleString("vi-VN")}
              {doc.createdAt
                ? ` · Tạo: ${new Date(doc.createdAt).toLocaleString("vi-VN")}`
                : ""}
              {doc.updatedByName || doc.updatedBy
                ? ` · Người sửa: ${doc.updatedByName || doc.updatedBy}`
                : ""}
            </p>
          )}
        </section>

        <section className={card}>
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h4 className="font-bold text-sm text-white">
              Nội dung bài giảng (Markdown &amp; KaTeX)
            </h4>
            <button
              type="button"
              className={button}
              onClick={() => setPreview((v) => !v)}
            >
              {preview ? "Quay lại soạn thảo" : "Xem trước nội dung đang soạn"}
            </button>
          </div>

          {preview ? (
            <div className="space-y-3 p-3 rounded-xl bg-[#090d20]/70 border border-white/10">
              <h2 className="text-lg font-bold text-white">
                {doc.title || "Bài giảng chưa có tiêu đề"}
              </h2>
              {doc.description && (
                <p className="text-xs text-slate-300">{doc.description}</p>
              )}
              {cover && <LessonAssetMedia asset={cover} />}
              <RichLessonContent
                content={doc.content}
                resolveAssetImage={resolveImage}
              />
              {assets
                .filter((a) => a.id !== cover?.id)
                .map((a) => (
                  <div
                    key={a.id}
                    className="pt-2 border-t border-white/10 space-y-1.5"
                  >
                    <h5 className="text-xs font-bold text-cyan-200">
                      {a.ten_tai_nguyen}
                    </h5>
                    <LessonAssetMedia asset={a} compact />
                  </div>
                ))}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  className="rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/50 px-3 py-2 text-xs font-bold text-emerald-200 transition cursor-pointer"
                  onClick={() =>
                    mathEditor.openForTextarea(textarea.current, (next) =>
                      field("content", next),
                    )
                  }
                >
                  ∑ Công thức (MathLive)
                </button>
                {MARKDOWN_SNIPPETS.map(([label, before, after]) => (
                  <button
                    key={label}
                    type="button"
                    className={button}
                    onClick={() =>
                      insertSnippet(
                        before,
                        after,
                        label.includes("Công thức") ? "x^2 + 1" : "Nội dung",
                      )
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="min-w-0">
                  <div className="mb-1.5 text-[11px] text-slate-400">
                    Nội dung Markdown / LaTeX
                  </div>
                  <textarea
                    ref={textarea}
                    className={`${control} w-full min-h-72 font-mono leading-relaxed`}
                    aria-label="Nội dung Markdown"
                    value={doc.content}
                    onChange={(e) => field("content", e.target.value)}
                  />
                </div>
                <div className="min-w-0 rounded-xl border border-white/10 bg-[#090d20]/70 p-3 max-h-[520px] overflow-y-auto">
                  <LiveStudentLessonPreview
                    lessonId={doc.id}
                    title={doc.title}
                    description={doc.description}
                    content={doc.content}
                    accessTier={doc.accessTier}
                    durationMinutes={doc.durationMinutes}
                    assets={assets}
                    keyPoints={points}
                    resolveAssetImage={resolveImage}
                  />
                </div>
              </div>
              <MathEditorDialog {...mathEditor.dialogProps} />
            </>
          )}
        </section>

        <AssetPicker
          rows={assets}
          setRows={setAssets}
          catalog={catalog}
          insertImage={(asset) =>
            insertSnippet(
              "\n![",
              `](scholyx-asset:${asset.id})\n`,
              asset.ten_tai_nguyen.replace(/[\[\]\\\r\n]/g, ""),
              true,
            )
          }
        />

        {initial.status === "published" && (
          <section className={card}>
            <button
              type="button"
              className={button}
              aria-expanded={publishedPreview}
              onClick={() => setPublishedPreview((open) => !open)}
            >
              {publishedPreview
                ? "Đóng bản xem Published"
                : "Xem bản Published từ máy chủ"}
            </button>
            {publishedPreview && (
              <PublishedLessonPreview
                lessonId={initial.id}
                expectedVersion={initial.version}
              />
            )}
          </section>
        )}

        {revision ? (
          <section className={card}>
            <KeyPointsManagerPanel
              lessonId={initial.id}
              readOnly={isScheduledLocked}
              draftItems={points}
              onDraftChange={setPoints}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <p role="status">
                Revision v{draftVersion} ·{" "}
                <strong className="text-cyan-300">
                  {LESSON_STATUS_LABELS[revState] ?? revState}
                </strong>
                {revState === "scheduled" && revScheduledAt && (
                  <span className="text-cyan-200">
                    {" "}· Tự động xuất bản lúc {new Date(revScheduledAt).toLocaleString("vi-VN")}
                  </span>
                )}
                {" · "}
                {busy
                  ? "Đang ghi…"
                  : dirty
                    ? "Có thay đổi chưa lưu"
                    : notice || "Đã đồng bộ máy chủ"}
              </p>
              <button
                type="button"
                className={`${button} inline-flex items-center gap-1.5`}
                onClick={() => void openDiffWithPublished()}
              >
                <GitCompare className="w-3.5 h-3.5 text-cyan-400" />
                <span>So sánh với bản Published</span>
              </button>
            </div>

            {scheduleBoxOpen && (
              <div className="rounded-xl bg-[#0b1120] border border-cyan-500/40 p-3 flex flex-wrap items-end gap-2.5 text-xs">
                <label className="grid gap-1 flex-1 min-w-[220px]">
                  <span className="font-semibold text-cyan-300">
                    Chọn ngày giờ hẹn xuất bản tự động (tương lai)
                  </span>
                  <input
                    type="datetime-local"
                    className={control}
                    value={revScheduledAt}
                    onChange={(e) => setRevScheduledAt(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  disabled={busy || !revScheduledAt.trim()}
                  className={primary}
                  onClick={() =>
                    void writeRevision("schedule", {
                      scheduledPublishAt: new Date(revScheduledAt).toISOString(),
                    })
                  }
                >
                  Xác nhận hẹn giờ
                </button>
                <button
                  type="button"
                  className={button}
                  onClick={() => setScheduleBoxOpen(false)}
                >
                  Đóng
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {!isScheduledLocked && (
                <button
                  type="button"
                  className={button}
                  disabled={blocked || !dirty}
                  onClick={() => void writeRevision("save")}
                >
                  Lưu nháp (Ctrl+S)
                </button>
              )}
              {revState === "draft" && (
                <button
                  type="button"
                  className={button}
                  disabled={blocked}
                  onClick={() => void writeRevision("submit_review")}
                >
                  Gửi duyệt (Chờ duyệt)
                </button>
              )}
              {(revState === "in_review" || revState === "scheduled") && (
                <button
                  type="button"
                  className={button}
                  onClick={() => void writeRevision("return_draft")}
                >
                  {revState === "scheduled" ? "Hủy hẹn giờ / Trả về nháp" : "Trả về nháp"}
                </button>
              )}
              <button
                type="button"
                className={`${button} inline-flex items-center gap-1.5`}
                disabled={blocked}
                onClick={() => setScheduleBoxOpen((v) => !v)}
              >
                <CalendarClock className="w-3.5 h-3.5 text-cyan-300" />
                <span>Hẹn giờ xuất bản</span>
              </button>
              <button
                type="button"
                className={primary}
                disabled={blocked}
                onClick={() => {
                  if (window.confirm("Xuất bản bản revision này ngay cho học sinh?"))
                    void writeRevision("publish");
                }}
              >
                Xuất bản revision ngay
              </button>
              <button
                type="button"
                className={button}
                onClick={() => {
                  if (
                    window.confirm(
                      "Lưu trữ bản nháp đã xác nhận trên máy chủ? Thay đổi chưa lưu sẽ bị bỏ.",
                    )
                  )
                    void writeRevision("cancel");
                }}
              >
                Hủy nháp
              </button>
              {blocked && !versionConflict && (
                <button
                  type="button"
                  className={button}
                  onClick={() => setBlocked(false)}
                >
                  Cho phép lưu lại
                </button>
              )}
            </div>
          </section>
        ) : (
          <div className="space-y-3">
            {scheduleBoxOpen && (
              <div className="rounded-xl bg-[#0b1120] border border-cyan-500/40 p-3 flex flex-wrap items-end gap-2.5 text-xs">
                <label className="grid gap-1 flex-1 min-w-[220px]">
                  <span className="font-semibold text-cyan-300">
                    Chọn ngày giờ hẹn xuất bản tự động cho bài giảng
                  </span>
                  <input
                    type="datetime-local"
                    className={control}
                    value={revScheduledAt}
                    onChange={(e) => setRevScheduledAt(e.target.value)}
                  />
                </label>
                <button
                  type="button"
                  disabled={busy || !revScheduledAt.trim()}
                  className={primary}
                  onClick={() =>
                    void save("scheduled", new Date(revScheduledAt).toISOString())
                  }
                >
                  Xác nhận hẹn giờ
                </button>
                <button
                  type="button"
                  className={button}
                  onClick={() => setScheduleBoxOpen(false)}
                >
                  Đóng
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={button}
                disabled={initial.status === "published"}
                onClick={() => void save("draft")}
              >
                Lưu bản nháp (Ctrl+S)
              </button>
              {initial.status !== "published" && (
                <button
                  type="button"
                  className={button}
                  onClick={() => void save("in_review")}
                >
                  Gửi duyệt (Chờ duyệt)
                </button>
              )}
              {initial.status !== "published" && (
                <button
                  type="button"
                  className={`${button} inline-flex items-center gap-1.5`}
                  onClick={() => setScheduleBoxOpen((v) => !v)}
                >
                  <CalendarClock className="w-3.5 h-3.5 text-cyan-300" />
                  <span>Hẹn giờ xuất bản</span>
                </button>
              )}
              {initial.status === "published" && (
                <p className="text-xs text-amber-200">
                  Dùng “Mở / tạo bản nháp độc lập” để chỉnh riêng. Nút cập nhật
                  legacy thay đổi ngay nội dung học sinh đọc.
                </p>
              )}
              <button
                type="button"
                className={primary}
                onClick={() => void save("published")}
              >
                {doc.status === "published"
                  ? "Cập nhật bản xuất bản"
                  : "Xuất bản bài giảng"}
              </button>
              {updatedAt && doc.status !== "archived" && (
                <button
                  type="button"
                  className={button}
                  onClick={() => void save("archived")}
                >
                  Ẩn bài giảng
                </button>
              )}
            </div>
          </div>
        )}
      </fieldset>

      <CmsMediaPickerModal
        open={ogPickerOpen}
        title="Chọn ảnh đại diện SEO (OG Image) cho bài giảng"
        selectedUrl={doc.ogImage ?? ""}
        onClose={() => setOgPickerOpen(false)}
        onSelect={(sel) => {
          field("ogImage", sel.url);
          setOgPickerOpen(false);
        }}
      />

      <LessonRevisionDiffModal
        open={diffModalOpen}
        loading={diffLoading}
        error={diffError}
        left={diffPair.left}
        right={diffPair.right}
        onClose={() => setDiffModalOpen(false)}
      />

      {error && (
        <div
          role="alert"
          className="text-xs text-rose-200 bg-rose-500/15 border border-rose-500/35 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{error}</span>
          {versionConflict && updatedAt && (
            <button
              type="button"
              className="px-3 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 text-amber-200 border border-amber-400/40 font-semibold cursor-pointer"
              onClick={() => {
                if (
                  !dirty ||
                  window.confirm("Tải lại sẽ bỏ thay đổi chưa lưu. Tiếp tục?")
                )
                  onReloadConflict(doc.id);
              }}
            >
              Tải lại bản mới nhất
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function TopicAssets({
  catalog,
  onSaved,
}: {
  catalog: CmsCatalog;
  onSaved?: () => void;
}) {
  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [loaded, setLoaded] = useState("");
  const [rows, setRows] = useState<CmsAsset[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const topics = catalog.topics.filter((item) => item.ma_mon === subject);

  useEffect(() => {
    setLoaded("");
    setStatus("");
    setError("");
    setRows([]);
    if (!subject || !topic) return;
    let active = true;
    lessonCms.links("topics", topic).then(
      (data) => {
        if (active) {
          setRows(data.items);
          setLoaded(topic);
        }
      },
      (e) => {
        if (active) setError(formatApiError(e));
      },
    );
    return () => {
      active = false;
    };
  }, [subject, topic]);

  return (
    <section className={card}>
      <h3 className="font-bold text-sm text-white flex items-center gap-2">
        <Layers className="w-4 h-4 text-cyan-400" />
        <span>Tài nguyên dùng chung theo Chủ đề</span>
      </h3>
      <p className="text-xs text-slate-400">
        Tài nguyên gắn ở cấp chủ đề sẽ tự động hiển thị trên các bài giảng thuộc
        chủ đề đó (đã khử trùng lặp tại backend).
      </p>

      <div className="grid gap-2.5 sm:grid-cols-2 text-xs text-slate-300">
        <label className="grid gap-1">
          Môn học
          <select
            className={control}
            value={subject}
            disabled={busy}
            onChange={(e) => {
              setSubject(e.target.value);
              setTopic("");
              setLoaded("");
              setRows([]);
              setStatus("");
              setError("");
            }}
          >
            <option value="">Chọn môn học</option>
            {catalog.subjects.map((item) => (
              <option key={item.ma_mon} value={item.ma_mon}>
                {item.ten_mon}
              </option>
            ))}
          </select>
        </label>

        <label className="grid gap-1">
          Chủ đề
          <select
            className={control}
            value={topic}
            disabled={busy || !subject}
            onChange={(e) => setTopic(e.target.value)}
          >
            <option value="">Chọn chủ đề</option>
            {topics.map((item) => (
              <option key={item.ma_chu_de} value={item.ma_chu_de}>
                {item.ten_chu_de}
                {item.khoi_lop ? ` · Lớp ${item.khoi_lop}` : ""}
                {item.trang_thai ? ` (${item.trang_thai})` : ""}
              </option>
            ))}
          </select>
        </label>
      </div>

      {subject && !topics.length && (
        <p className="text-xs text-slate-400">Môn học này chưa có chủ đề.</p>
      )}

      {topic && loaded === topic && (
        <fieldset disabled={busy} className="space-y-3">
          <AssetPicker
            key={topic}
            rows={rows}
            setRows={setRows}
            catalog={catalog}
          />
          <button
            type="button"
            className={primary}
            onClick={async () => {
              setBusy(true);
              setStatus("");
              setError("");
              try {
                const data = await lessonCms.saveLinks("topics", topic, rows);
                setRows(data.items);
                setStatus("Đã lưu danh sách tài nguyên cho chủ đề.");
                onSaved?.();
              } catch (e) {
                setError(formatApiError(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Đang lưu…" : "Lưu tài nguyên chủ đề"}
          </button>
        </fieldset>
      )}

      {status && (
        <p role="status" className="text-xs text-emerald-300">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-rose-300">
          {error}
        </p>
      )}
    </section>
  );
}

export const LessonCmsPanel: React.FC = () => {
  const { currentUser, notifyCmsContentChanged, screenParams } = useApp();
  const isQtndWorkspace = currentUser.role === "qtnd";
  const [view, setView] = useState<"lessons" | "assets" | "topics" | "curriculum" | "audit">(() =>
    screenParams?.view === "assets" ||
    screenParams?.view === "topics" ||
    screenParams?.view === "curriculum" ||
    screenParams?.view === "audit"
      ? screenParams.view
      : "lessons",
  );
  const [catalogRev, setCatalogRev] = useState(0);
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [catalog, setCatalog] = useState<CmsCatalog>();
  const [filters, setFilters] = useState({
    search: "",
    subjectId: "",
    topicId: "",
    status: "" as "" | LessonStatus,
  });
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [assetRevision, setAssetRevision] = useState(0);
  const [result, setResult] = useState<{
    items: CmsLessonRow[];
    hasMore: boolean;
  }>({
    items: [],
    hasMore: false,
  });
  const [editor, setEditor] = useState<{
    initial: CmsLesson;
    initialAssets: CmsAsset[];
    updatedAt?: string;
    revision?: LessonDraft;
  }>();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [opening, setOpening] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    lessonCms.catalog().then(
      (data) => {
        if (active) setCatalog(data);
      },
      (e) => {
        if (active) setError(formatApiError(e));
      },
    );
    return () => {
      active = false;
    };
  }, [catalogRev]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const timer = window.setTimeout(() => {
      lessonCms
        .lessons({ ...filters, page }, { signal: controller.signal })
        .then(
          (data) => {
            if (active) setResult(data);
          },
          (e) => {
            if (
              active &&
              !(e instanceof DOMException && e.name === "AbortError")
            ) {
              setError(formatApiError(e));
            }
          },
        )
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [filters, page, revision]);

  const setFilter = <K extends keyof typeof filters>(
    key: K,
    value: (typeof filters)[K],
  ) => {
    setFilters((f) => ({
      ...f,
      [key]: value,
      ...(key === "subjectId" ? { topicId: "" } : {}),
    }));
    setPage(1);
  };

  async function openEditor(id: string) {
    setOpening(true);
    setHistory([]);
    setHistoric(undefined);
    setError("");
    setNotice("");
    try {
      const [info, links, draftState] = await Promise.all([
        lessonCms.lesson(id),
        lessonCms.links("lessons", id),
        revisionRequest(id, "draft").catch(() => ({ draft: null } as DraftResponse)),
      ]);
      const openDraft = draftState.draft;
      if (openDraft) {
        const rows = await Promise.all(
          openDraft.assetLinks.map(async (link): Promise<CmsAsset> => {
            try {
              return { ...(await lessonCms.detail(link.id)).asset, ...link };
            } catch (error) {
              if (!(error instanceof ApiError) || error.status !== 404)
                throw error;
              return {
                ...link,
                ten_tai_nguyen: `Tài nguyên đã mất: ${link.id}`,
                mo_ta: null,
                loai_tai_nguyen: "document",
                nguon_tai_nguyen: "upload",
                dinh_dang: "",
                trang_thai: "archived",
              };
            }
          }),
        );
        setEditor({
          initial: { ...info.item.payload, ...openDraft.document },
          initialAssets: rows,
          updatedAt: info.item.updated_at,
          revision: openDraft,
        });
        setNotice(
          `Bài giảng đang có bản revision chưa xuất bản (${LESSON_STATUS_LABELS[openDraft.state] ?? openDraft.state}) — hệ thống đã tự động mở bản này để tránh xung đột phiên bản.`,
        );
      } else {
        setEditor({
          initial: info.item.payload,
          initialAssets: links.items,
          updatedAt: info.item.updated_at,
        });
      }
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setOpening(false);
    }
  }

  async function openRevision() {
    if (!editor || opening) return;
    setOpening(true);
    setError("");
    try {
      const id = editor.initial.id;
      const result = await revisionRequest(id, "draft");
      const rev =
        result.draft ??
        (
          await revisionRequest(id, "draft", "POST", {
            expectedVersion: editor.initial.version,
          })
        ).draft;
      if (!rev) throw new Error("Không có bản nháp từ máy chủ.");
      const rows = await Promise.all(
        rev.assetLinks.map(async (link): Promise<CmsAsset> => {
          try {
            return { ...(await lessonCms.detail(link.id)).asset, ...link };
          } catch (error) {
            if (!(error instanceof ApiError) || error.status !== 404)
              throw error;
            return {
              ...link,
              ten_tai_nguyen: `Tài nguyên đã mất: ${link.id}`,
              mo_ta: null,
              loai_tai_nguyen: "document",
              nguon_tai_nguyen: "upload",
              dinh_dang: "",
              trang_thai: "archived",
            };
          }
        }),
      );
      setEditor({
        ...editor,
        initial: { ...editor.initial, ...rev.document },
        initialAssets: rows,
        revision: rev,
      });
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setOpening(false);
    }
  }

  const [historic, setHistoric] = useState<LessonDraft>();
  const [historyDiffOpen, setHistoryDiffOpen] = useState(false);
  const [historyDiffLoading, setHistoryDiffLoading] = useState(false);
  const [historyDiffError, setHistoryDiffError] = useState("");
  const [historyDiffPair, setHistoryDiffPair] = useState<{
    left: RevisionCompareSnapshot | null;
    right: RevisionCompareSnapshot | null;
  }>({ left: null, right: null });
  const [compareLeftRevId, setCompareLeftRevId] = useState("");
  const [compareRightRevId, setCompareRightRevId] = useState("published");

  async function openHistoryDiff(lessonId: string, leftRef: string, rightRef: string) {
    setHistoryDiffOpen(true);
    setHistoryDiffLoading(true);
    setHistoryDiffError("");
    try {
      const res = await compareLessonRevisions(lessonId, leftRef, rightRef);
      setHistoryDiffPair({ left: res.left, right: res.right });
    } catch (e) {
      setHistoryDiffError(formatApiError(e, "Không tải được so sánh phiên bản."));
    } finally {
      setHistoryDiffLoading(false);
    }
  }
  async function showHistoric(lessonId: string, revisionId: string) {
    try {
      setHistoric(
        (
          await revisionRequest<{ revision: LessonDraft }>(
            lessonId,
            `history/${revisionId}`,
          )
        ).revision,
      );
    } catch (e) {
      setError(formatApiError(e));
    }
  }
  const [history, setHistory] = useState<RevisionHistoryItem[]>([]);
  async function loadHistory() {
    if (!editor) return;
    try {
      setHistory(
        (
          await revisionRequest<{ items: RevisionHistoryItem[] }>(
            editor.initial.id,
            "history",
          )
        ).items,
      );
    } catch (e) {
      setError(formatApiError(e));
    }
  }
  async function restoreRevision(revisionId: string) {
    if (
      !editor ||
      opening ||
      !window.confirm("Khôi phục thành nháp mới, không thay Published?")
    )
      return;
    setOpening(true);
    try {
      await revisionRequest(editor.initial.id, "restore", "POST", {
        revisionId,
        expectedVersion: editor.initial.version,
      });
      setNotice(
        "Đã khôi phục thành nháp. Chọn “Mở / tạo bản nháp độc lập” để chỉnh sửa.",
      );
    } catch (e) {
      setError(formatApiError(e));
    } finally {
      setOpening(false);
    }
  }

  useEffect(() => {
    if (
      screenParams?.view === "lessons" ||
      screenParams?.view === "assets" ||
      screenParams?.view === "topics" ||
      screenParams?.view === "curriculum" ||
      screenParams?.view === "audit"
    ) {
      setView(screenParams.view);
      if (screenParams.view !== "lessons") {
        setEditor(undefined);
      }
    }
  }, [screenParams?.view]);

  useEffect(() => {
    if (screenParams?.openLessonId && catalog && !opening) {
      void openEditor(String(screenParams.openLessonId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screenParams?.openLessonId, Boolean(catalog)]);

  return (
    <section className="space-y-5" aria-labelledby="cms-lesson-heading">
      <header className={`${card} border-slate-800`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              <span>Quản lý Học liệu &amp; Bài giảng THPT</span>
            </p>
            <h3
              className="text-lg sm:text-xl font-bold text-white mt-0.5"
              id="cms-lesson-heading"
            >
              Cây Chương Mục, Biên Soạn Bài Giảng &amp; Kho Tài Nguyên CMS
            </h3>
          </div>

          <nav
            className="flex flex-wrap gap-2"
            aria-label="Phân mục quản lý bài giảng và tài nguyên"
          >
            {(
              [
                ["lessons", "Bài giảng"],
                ["curriculum", "Cây chương trình"],
                ["assets", "Kho tài nguyên"],
                ["topics", "Tài nguyên chủ đề"],
                ["audit", "Nhật ký CMS"],
              ] as const
            ).map(([key, label]) => (
              <button
                type="button"
                key={key}
                className={view === key ? primary : button}
                aria-pressed={view === key}
                disabled={opening}
                onClick={() => {
                  if (editor) setEditor(undefined);
                  setView(key);
                }}
              >
                {label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      {error && (
        <p
          role="alert"
          className="text-xs text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3.5 py-2.5"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3.5 py-2.5"
        >
          {notice}
        </p>
      )}

      {view === "curriculum" && (
        <CurriculumTreePanel
          onMutated={() => {
            setCatalogRev((n) => n + 1);
            notifyCmsContentChanged();
          }}
        />
      )}

      {view === "audit" && <CmsAuditLogPanel />}

      {view === "assets" && (
        <div className="space-y-4">
          <AssetForm
            onCreated={() => {
              setAssetRevision((n) => n + 1);
              notifyCmsContentChanged();
            }}
          />
          <AssetBrowser
            revision={assetRevision}
            catalog={catalog}
            onMutated={notifyCmsContentChanged}
          />
        </div>
      )}

      {view === "topics" && catalog && (
        <TopicAssets catalog={catalog} onSaved={notifyCmsContentChanged} />
      )}

      {view === "lessons" &&
        (editor && catalog ? (
          <>
            {editor.updatedAt && !editor.revision && (
              <section className={`${card} border-emerald-500/30`}>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Quy trình biên tập an toàn (Revision Workflow)</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300">
                      Khuyến nghị mở bản nháp độc lập để tự động lưu thay đổi, chỉnh sửa kiến thức trọng tâm và kiểm tra kỹ trước khi xuất bản cho học sinh.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      className={primary}
                      disabled={opening}
                      onClick={() => void openRevision()}
                    >
                      Mở / tạo bản nháp độc lập
                    </button>
                    <button
                      type="button"
                      className={`${button} inline-flex items-center gap-1.5`}
                      onClick={() => void loadHistory()}
                    >
                      <History className="w-3.5 h-3.5" />
                      <span>Tải lịch sử revision</span>
                    </button>
                  </div>
                </div>

                {history.length > 0 && (
                  <div className="pt-3 border-t border-slate-800 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-400">
                        Lịch sử các phiên bản của bài giảng ({history.length})
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <select
                          className={`${control} !py-1 !text-xs`}
                          value={compareLeftRevId || history[0]?.id || ""}
                          onChange={(e) => setCompareLeftRevId(e.target.value)}
                          aria-label="Chọn phiên bản cũ (trái)"
                        >
                          {history.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.published_version ? `v${h.published_version}` : h.state} · {h.id.slice(0, 6)}
                            </option>
                          ))}
                        </select>
                        <span className="text-slate-500">vs</span>
                        <select
                          className={`${control} !py-1 !text-xs`}
                          value={compareRightRevId}
                          onChange={(e) => setCompareRightRevId(e.target.value)}
                          aria-label="Chọn phiên bản mới (phải)"
                        >
                          <option value="published">Bản hiện hành (v{editor.initial.version})</option>
                          {history.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.published_version ? `v${h.published_version}` : h.state} · {h.id.slice(0, 6)}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          className={`${button} !py-1 !text-xs inline-flex items-center gap-1`}
                          onClick={() =>
                            void openHistoryDiff(
                              editor.initial.id,
                              compareLeftRevId || history[0].id,
                              compareRightRevId,
                            )
                          }
                        >
                          <GitCompare className="w-3.5 h-3.5 text-cyan-400" />
                          <span>So sánh 2 bản</span>
                        </button>
                      </div>
                    </div>
                    <div className="divide-y divide-slate-800 rounded-lg border border-slate-800 overflow-hidden">
                      {history.map((item) => (
                        <div
                          key={item.id}
                          className="px-3.5 py-2.5 bg-[#0b1120] flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full font-semibold bg-slate-800 text-slate-200">
                              {item.state}
                            </span>
                            <span className="font-mono text-emerald-400">
                              {item.published_version
                                ? `v${item.published_version}`
                                : "nháp"}
                            </span>
                            <span className="text-slate-400">
                              {item.updated_at
                                ? new Date(item.updated_at).toLocaleString("vi-VN")
                                : ""}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              className={`${button} inline-flex items-center gap-1`}
                              disabled={opening}
                              onClick={() =>
                                void openHistoryDiff(editor.initial.id, item.id, "published")
                              }
                            >
                              <GitCompare className="w-3.5 h-3.5 text-cyan-400" />
                              <span>So sánh bản hiện hành</span>
                            </button>
                            <button
                              type="button"
                              className={button}
                              disabled={opening}
                              onClick={() =>
                                void showHistoric(editor.initial.id, item.id)
                              }
                            >
                              Xem chỉ đọc
                            </button>
                            <button
                              type="button"
                              className={button}
                              disabled={opening}
                              onClick={() => void restoreRevision(item.id)}
                            >
                              Khôi phục thành nháp
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <LessonRevisionDiffModal
                  open={historyDiffOpen}
                  loading={historyDiffLoading}
                  error={historyDiffError}
                  left={historyDiffPair.left}
                  right={historyDiffPair.right}
                  onClose={() => setHistoryDiffOpen(false)}
                />
                {historic?.document.id === editor.initial.id && (
                  <section aria-label="Revision chỉ đọc" className={card}>
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-white">
                        Bản lưu lịch sử: {historic.document.title}
                      </h4>
                      <button
                        type="button"
                        className={button}
                        onClick={() => setHistoric(undefined)}
                      >
                        Đóng lịch sử
                      </button>
                    </div>
                    <RichLessonContent content={historic.document.content} />
                    {historic.keyPoints.map((point) => (
                      <section key={point.id} className="pt-2 border-t border-slate-800">
                        <h5 className="text-xs font-semibold text-white mb-1">{point.title}</h5>
                        <RichLessonContent content={point.content} />
                      </section>
                    ))}
                    <p className="text-xs text-slate-400">
                      {historic.assetLinks.length} liên kết tài nguyên lịch sử;
                      không phát tệp hiện hành thay cho tệp lịch sử.
                    </p>
                  </section>
                )}
              </section>
            )}
            <LessonEditor
              key={`${editor.initial.id}-${editor.initial.version ?? 0}-${editor.revision?.id ?? "legacy"}`}
              {...editor}
              catalog={catalog}
              close={() => setEditor(undefined)}
              onReloadConflict={(id) => void openEditor(id)}
              onSaved={(action) => {
                setEditor(undefined);
                setRevision((v) => v + 1);
                if (action !== "cancel") notifyCmsContentChanged();
                setNotice(
                  action === "cancel"
                    ? "Đã lưu trữ bản nháp; Published không thay đổi."
                    : action === "publish"
                      ? "Đã xuất bản revision."
                      : "Đã lưu nội dung bài giảng và danh sách tài nguyên liên kết.",
                );
              }}
            />
            {editor.updatedAt && !editor.revision && (
              <KeyPointsManagerPanel
                key={editor.initial.id}
                lessonId={editor.initial.id}
                lessonVersion={editor.initial.version}
                readOnly={editor.initial.status !== "draft"}
                onVersionSaved={(nextVersion) => {
                  setEditor((curr) =>
                    curr && curr.initial.id === editor.initial.id
                      ? { ...curr, initial: { ...curr.initial, version: nextVersion } }
                      : curr,
                  );
                }}
              />
            )}
          </>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-[270px_1fr] gap-5 items-start">
            {/* Left Panel: Curriculum Subject & Topic Tree */}
            <aside
              aria-label="Cây chương mục môn học"
              className={`${card} min-w-0 max-h-[60vh] overflow-y-auto xl:sticky ${
                isQtndWorkspace
                  ? "xl:top-0 xl:max-h-[calc(100dvh-5.5rem)]"
                  : "xl:top-20 xl:max-h-[calc(100dvh-6.5rem)]"
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Cây chương mục
                </span>
                {(filters.subjectId || filters.topicId) && (
                  <button
                    type="button"
                    onClick={() => {
                      setFilters((f) => ({ ...f, subjectId: "", topicId: "" }));
                      setPage(1);
                    }}
                    className="text-xs font-semibold text-emerald-400 hover:underline cursor-pointer"
                  >
                    Tất cả
                  </button>
                )}
              </div>

              {!catalog ? (
                <p className="text-xs text-slate-400">Đang tải danh mục môn học…</p>
              ) : (
                <div className="space-y-1 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setFilters((f) => ({ ...f, subjectId: "", topicId: "" }));
                      setPage(1);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg font-semibold transition flex items-center justify-between cursor-pointer ${
                      !filters.subjectId
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : "text-slate-300 hover:bg-slate-800/60"
                    }`}
                  >
                    <span>Tất cả môn học</span>
                    <span className="text-[11px] text-slate-400">
                      {catalog.subjects.length} môn
                    </span>
                  </button>

                  {catalog.subjects.map((sub) => {
                    const subTopics = catalog.topics.filter(
                      (t) => t.ma_mon === sub.ma_mon,
                    );
                    const isSubSelected = filters.subjectId === sub.ma_mon;
                    const isExpanded =
                      expandedSubjects[sub.ma_mon] ?? isSubSelected;

                    return (
                      <div key={sub.ma_mon} className="space-y-1">
                        <div
                          className={`flex items-center rounded-lg transition ${
                            isSubSelected && !filters.topicId
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                              : "text-slate-200 hover:bg-slate-800/60"
                          }`}
                        >
                          <button
                            type="button"
                            aria-label={`Mở rộng ${sub.ten_mon}`}
                            onClick={() =>
                              setExpandedSubjects((prev) => ({
                                ...prev,
                                [sub.ma_mon]: !isExpanded,
                              }))
                            }
                            className="p-2 text-slate-400 hover:text-white cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFilter("subjectId", sub.ma_mon);
                              setExpandedSubjects((prev) => ({
                                ...prev,
                                [sub.ma_mon]: true,
                              }));
                            }}
                            className="flex-1 text-left py-2 pr-2.5 font-medium truncate flex items-center justify-between gap-1 cursor-pointer"
                          >
                            <span className="truncate">{sub.ten_mon}</span>
                            <span className="text-[11px] text-slate-500 shrink-0">
                              {subTopics.length}
                            </span>
                          </button>
                        </div>

                        {isExpanded && subTopics.length > 0 && (
                          <div className="pl-5 space-y-0.5 border-l border-slate-800 ml-3.5">
                            {subTopics.map((tp) => {
                              const activeTopic = filters.topicId === tp.ma_chu_de;
                              return (
                                <button
                                  key={tp.ma_chu_de}
                                  type="button"
                                  onClick={() => {
                                    setFilters((f) => ({
                                      ...f,
                                      subjectId: sub.ma_mon,
                                      topicId: tp.ma_chu_de,
                                    }));
                                    setPage(1);
                                  }}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-md transition block truncate cursor-pointer ${
                                    activeTopic
                                      ? "bg-emerald-500/15 text-emerald-300 font-semibold"
                                      : "text-slate-400 hover:text-white hover:bg-slate-800/50"
                                  }`}
                                  title={tp.ten_chu_de}
                                >
                                  {tp.ten_chu_de}
                                  {tp.khoi_lop ? ` (K${tp.khoi_lop})` : ""}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* Right Panel: Filter Toolbar & Lesson Data Table */}
            <section className={`${card} min-w-0`}>
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
                  <input
                    className={`${control} flex-1 min-w-[180px]`}
                    aria-label="Tìm bài giảng"
                    placeholder="Tìm bài giảng theo tên…"
                    value={filters.search}
                    onChange={(e) => setFilter("search", e.target.value)}
                  />
                  <select
                    className={control}
                    aria-label="Lọc môn học"
                    value={filters.subjectId}
                    onChange={(e) => setFilter("subjectId", e.target.value)}
                  >
                    <option value="">Mọi môn</option>
                    {catalog?.subjects.map((s) => (
                      <option key={s.ma_mon} value={s.ma_mon}>
                        {s.ten_mon}
                      </option>
                    ))}
                  </select>
                  <select
                    className={control}
                    aria-label="Lọc chủ đề"
                    value={filters.topicId}
                    onChange={(e) => setFilter("topicId", e.target.value)}
                  >
                    <option value="">Mọi chủ đề</option>
                    {catalog?.topics
                      .filter(
                        (t) =>
                          !filters.subjectId || t.ma_mon === filters.subjectId,
                      )
                      .map((t) => (
                        <option key={t.ma_chu_de} value={t.ma_chu_de}>
                          {t.ten_chu_de}
                        </option>
                      ))}
                  </select>
                  <select
                    className={control}
                    aria-label="Lọc trạng thái"
                    value={filters.status}
                    onChange={(e) =>
                      setFilter("status", e.target.value as typeof filters.status)
                    }
                  >
                    <option value="">Mọi trạng thái</option>
                    {Object.entries(LESSON_STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  className={`${primary} inline-flex items-center gap-1.5 shrink-0`}
                  disabled={!catalog || opening}
                  onClick={() => {
                    setNotice("");
                    setEditor({
                      initial: {
                        id: `lesson-${crypto.randomUUID()}`,
                        title: "",
                        content: "",
                        subjectId: filters.subjectId,
                        chapterId: filters.topicId,
                        status: "draft",
                        accessTier: "free",
                        displayOrder: 0,
                        durationMinutes: null,
                      },
                      initialAssets: [],
                    });
                  }}
                >
                  <Plus className="w-4 h-4" />
                  <span>Tạo bài giảng</span>
                </button>
              </div>

              {loading ? (
                <p className="text-sm text-slate-400 py-6 text-center">
                  Đang tải danh sách bài giảng…
                </p>
              ) : result.items.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-slate-800">
                  <table className="qtnd-table">
                    <thead>
                      <tr>
                        <th>Tên bài giảng</th>
                        <th>Môn học &amp; Chủ đề</th>
                        <th>Quyền xem</th>
                        <th>Trạng thái</th>
                        <th className="text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.items.map(({ id, payload }) => {
                        const subjectName =
                          catalog?.subjects.find(
                            (s) =>
                              s.ma_mon.toLowerCase() ===
                              (payload.subjectId || "").toLowerCase(),
                          )?.ten_mon || payload.subjectId;
                        const topicObj = catalog?.topics.find(
                          (t) => t.ma_chu_de === payload.chapterId,
                        );
                        const topicName =
                          topicObj?.ten_chu_de ||
                          payload.topic ||
                          payload.chapterId;
                        const statusCls =
                          payload.status === "published"
                            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                            : payload.status === "archived"
                              ? "bg-slate-500/15 text-slate-300 border-slate-500/30"
                              : "bg-amber-500/15 text-amber-300 border-amber-500/30";

                        return (
                          <tr key={id}>
                            <td>
                              <strong className="text-white text-sm block">
                                {payload.title}
                              </strong>
                              <span className="text-xs text-slate-500 font-mono">
                                {id}
                                {payload.version !== undefined
                                  ? ` · v${payload.version}`
                                  : ""}
                              </span>
                            </td>
                            <td>
                              <div className="text-sm font-medium text-slate-200">
                                {subjectName}
                                {topicObj?.khoi_lop
                                  ? ` · Lớp ${topicObj.khoi_lop}`
                                  : ""}
                              </div>
                              <div className="text-xs text-slate-400">
                                {topicName}
                              </div>
                            </td>
                            <td>
                              <span className="px-2 py-0.5 rounded text-xs font-semibold uppercase bg-slate-800 text-slate-200">
                                {payload.accessTier}
                              </span>
                            </td>
                            <td>
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusCls}`}
                              >
                                {LESSON_STATUS_LABELS[payload.status] ||
                                  payload.status}
                              </span>
                            </td>
                            <td className="text-right whitespace-nowrap">
                              <button
                                type="button"
                                className={button}
                                disabled={!catalog || opening}
                                onClick={() => void openEditor(id)}
                              >
                                Mở biên tập &amp; Tài nguyên
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {!loading && !result.items.length && !error && (
                <p className="text-sm text-slate-400 py-8 text-center border border-dashed border-slate-700 rounded-xl">
                  Không tìm thấy bài giảng phù hợp với bộ lọc hiện tại.
                </p>
              )}

              <div className="flex items-center justify-between gap-2 text-xs sm:text-sm pt-1">
                <span className="text-slate-400">
                  Hiển thị {result.items.length} bài giảng ở trang {page}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    className={button}
                    disabled={page === 1 || loading}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Trang trước
                  </button>
                  <span className="text-slate-300 font-medium">Trang {page}</span>
                  <button
                    type="button"
                    className={button}
                    disabled={!result.hasMore || loading || !!error}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Trang sau
                  </button>
                </div>
              </div>
            </section>
          </div>
        ))}
    </section>
  );
};
