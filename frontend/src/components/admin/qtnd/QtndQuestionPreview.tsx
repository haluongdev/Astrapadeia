import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, ImageOff } from 'lucide-react';
import { RichLessonContent } from '../../common/RichLessonContent';
import {
  FORMAT_LABELS,
  LEVEL_LABELS,
  resolveQuestionImageUrl,
  type QuestionDraft,
} from './qtndTypes';

interface QtndQuestionPreviewProps {
  draft: QuestionDraft;
}

export const QtndQuestionPreview: React.FC<QtndQuestionPreviewProps> = ({ draft }) => {
  const [imgError, setImgError] = useState(false);
  const resolvedImgUrl = resolveQuestionImageUrl(draft.imageUrl);

  useEffect(() => {
    setImgError(false);
  }, [resolvedImgUrl]);

  return (
    <article className="rounded-xl border border-emerald-500/35 bg-[#0b1120] p-4 sm:p-5 space-y-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
          Bản xem trước chuẩn hiển thị cho học sinh
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
            {FORMAT_LABELS[draft.format]}
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300">
            {LEVEL_LABELS[draft.level]}
          </span>
        </div>
      </div>

      {/* Stem */}
      <div className="text-slate-100 leading-relaxed">
        {draft.content.trim() ? (
          <RichLessonContent content={draft.content} />
        ) : (
          <p className="italic text-slate-500">(Chưa nhập nội dung đề bài)</p>
        )}
      </div>

      {/* Illustration image */}
      {resolvedImgUrl && !imgError && (
        <div className="flex justify-center">
          <img
            className="max-h-64 rounded-lg border border-slate-700 bg-white/95 p-1.5 object-contain"
            src={resolvedImgUrl}
            alt="Ảnh minh họa câu hỏi"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
          />
        </div>
      )}
      {resolvedImgUrl && imgError && (
        <div className="flex items-center gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg px-3 py-2">
          <ImageOff className="w-4 h-4 shrink-0" />
          <span>Không tải được ảnh minh họa. Vui lòng kiểm tra hoặc tải lại ảnh.</span>
        </div>
      )}

      {/* Format-specific answer preview */}
      {draft.format === 'nhieu_lua_chon' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {(['A', 'B', 'C', 'D'] as const).map((letter, idx) => {
            const isCorrect = draft.mcqAnswer === idx;
            return (
              <div
                key={letter}
                className={`p-3 rounded-lg border flex items-start gap-2.5 ${
                  isCorrect
                    ? 'border-emerald-500/60 bg-emerald-950/30 text-emerald-100'
                    : 'border-slate-800 bg-[#111827] text-slate-200'
                }`}
              >
                <span
                  className={`font-bold text-xs px-2 py-0.5 rounded shrink-0 ${
                    isCorrect ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {letter}
                </span>
                <div className="flex-1 min-w-0">
                  {draft.options[idx]?.trim() ? (
                    <RichLessonContent content={draft.options[idx]} mode="inline" />
                  ) : (
                    <span className="italic text-slate-500">(Trống)</span>
                  )}
                </div>
                {isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
              </div>
            );
          })}
        </div>
      )}

      {draft.format === 'dung_sai' && (
        <div className="space-y-2">
          {(['a', 'b', 'c', 'd'] as const).map((letter, idx) => {
            const isTrue = draft.tfAnswers[idx];
            return (
              <div
                key={letter}
                className="p-3 rounded-lg border border-slate-800 bg-[#111827] flex items-start justify-between gap-3"
              >
                <div className="flex items-start gap-2 flex-1 min-w-0">
                  <span className="font-bold text-cyan-300 shrink-0">{letter})</span>
                  <div className="text-slate-200 min-w-0">
                    {draft.options[idx]?.trim() ? (
                      <RichLessonContent content={draft.options[idx]} mode="inline" />
                    ) : (
                      <span className="italic text-slate-500">(Trống)</span>
                    )}
                  </div>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0 ${
                    isTrue
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                  }`}
                >
                  {isTrue ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  <span>{isTrue ? 'Đúng' : 'Sai'}</span>
                </span>
              </div>
            );
          })}
        </div>
      )}

      {draft.format === 'tra_loi_ngan' && (
        <div className="p-3 rounded-lg border border-amber-500/35 bg-amber-950/15 flex flex-wrap items-center gap-3 text-xs">
          <span className="font-semibold text-amber-300">Đáp án chuẩn:</span>
          <span className="px-2.5 py-1 rounded bg-[#111827] border border-slate-700 font-mono text-sm font-bold text-white">
            {draft.shortAnswer.trim() || '(Chưa nhập)'}
          </span>
          {draft.unit.trim() && (
            <span className="text-slate-300">
              Đơn vị: <strong className="text-white">{draft.unit.trim()}</strong>
            </span>
          )}
          {draft.tolerance.trim() !== '' && (
            <span className="text-slate-400">
              Sai số cho phép: <strong className="text-cyan-300">±{draft.tolerance.trim()}</strong>
            </span>
          )}
        </div>
      )}

      {/* Explanation with full KaTeX */}
      <div className="pt-3 border-t border-slate-800 space-y-1.5">
        <div className="text-xs font-bold uppercase text-cyan-400">Lời giải chi tiết</div>
        {draft.explanation.trim() ? (
          <div className="text-slate-200 leading-relaxed">
            <RichLessonContent content={draft.explanation} />
          </div>
        ) : (
          <p className="text-xs italic text-amber-300">Chưa có lời giải chi tiết.</p>
        )}
      </div>
    </article>
  );
};
