import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCw, Sparkles, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { buildFlashcardsFromPublishedLessons } from '../utils/studentQtvSyncBatch3Helpers';
import { RichLessonContent } from './common/RichLessonContent';

/**
 * FlashcardFlipBox — Hộp Flashcard 3D lật mặt lấy 100% từ Kiến thức trọng tâm & Công thức
 * của các bài giảng thật đã xuất bản trên PostgreSQL (ẩn gọn khi chưa có dữ liệu thật).
 */
export const FlashcardFlipBox: React.FC = () => {
  const { lessons, subjects, chapters, navigateTo, setActiveLessonId } = useApp();
  const cards = useMemo(
    () => buildFlashcardsFromPublishedLessons(lessons, subjects, chapters, 8),
    [lessons, subjects, chapters]
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const flipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (cards.length > 0 && currentIndex >= cards.length) {
      setCurrentIndex(0);
      setIsFlipped(false);
    }
  }, [cards.length, currentIndex]);

  useEffect(() => {
    return () => {
      if (flipTimerRef.current) {
        clearTimeout(flipTimerRef.current);
      }
    };
  }, []);

  if (cards.length === 0) {
    return null;
  }

  const safeIndex = currentIndex < cards.length ? currentIndex : 0;
  const card = cards[safeIndex];

  const handleNext = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    setIsFlipped(false);
    if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
    flipTimerRef.current = setTimeout(() => {
      setCurrentIndex((prev) => (prev + 1) % cards.length);
    }, 150);
  };

  const handlePrev = (e: React.MouseEvent | React.KeyboardEvent) => {
    e.stopPropagation();
    setIsFlipped(false);
    if (flipTimerRef.current) clearTimeout(flipTimerRef.current);
    flipTimerRef.current = setTimeout(() => {
      setCurrentIndex((prev) => (prev - 1 + cards.length) % cards.length);
    }, 150);
  };

  return (
    <div className="space-y-3">
      <div className="px-4 py-2.5 rounded-2xl cosmic-card border border-indigo-400/25 shadow-sm flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          <h4 className="text-sm font-bold text-white font-space flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            Hộp Flashcard 3D Trọng Tâm Bài Học
          </h4>
        </div>
        <div className="flex items-center gap-1 text-xs font-semibold text-slate-400">
          <span>{safeIndex + 1} / {cards.length}</span>
          {cards.length > 1 && (
            <div className="flex items-center gap-1 ml-2">
              <button
                type="button"
                onClick={handlePrev}
                onKeyDown={(e) => e.stopPropagation()}
                className="p-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition interactive-bounce focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 cursor-pointer"
                title="Thẻ trước"
                aria-label="Thẻ ghi nhớ trước đó"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                onKeyDown={(e) => e.stopPropagation()}
                className="p-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition interactive-bounce focus:outline-none focus-visible:ring-1 focus-visible:ring-cyan-400 cursor-pointer"
                title="Thẻ tiếp theo"
                aria-label="Thẻ ghi nhớ tiếp theo"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 3D Flip Container */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`Thẻ ghi nhớ: ${card.frontTitle}. Bấm phím cách hoặc Enter để lật mặt xem trọng tâm.`}
        aria-pressed={isFlipped}
        onClick={() => setIsFlipped(!isFlipped)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsFlipped((prev) => !prev);
          }
        }}
        className="flip-container h-56 w-full cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050816] rounded-2xl"
      >
        <div className={`flipper w-full h-full ${isFlipped ? 'flipped' : ''}`}>
          {/* Front Face */}
          <div
            className={`front w-full h-full rounded-2xl p-5 cosmic-card border bg-gradient-to-br ${card.color} flex flex-col justify-between shadow-lg`}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-cyan-300 truncate">
                  {card.subject} • {card.topic}
                </span>
                <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1 group-hover:text-cyan-300 transition shrink-0">
                  <RotateCw className="w-3 h-3 group-hover:rotate-180 transition duration-500" />
                  Bấm để lật xem đáp án
                </span>
              </div>
              <h5 className="text-sm sm:text-base font-bold text-white mb-2 leading-snug line-clamp-2">
                {card.frontTitle}
              </h5>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-medium line-clamp-3">
                {card.frontContent}
              </p>
            </div>

            <div className="text-xs font-semibold text-cyan-300 italic flex items-center justify-between gap-2">
              <span className="truncate">{card.frontHint}</span>
            </div>
          </div>

          {/* Back Face (Answer & Method) */}
          <div className="back w-full h-full rounded-2xl p-5 cosmic-glass border border-cyan-400/50 bg-gradient-to-br from-[#0c1333] via-[#0f173d] to-[#151c45] flex flex-col justify-between shadow-2xl">
            <div className="min-h-0 overflow-y-auto space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> Kiến Thức Trọng Tâm &amp; Công Thức
                </span>
                <span className="text-[11px] text-slate-400 flex items-center gap-1 shrink-0">
                  <RotateCw className="w-3 h-3" /> Bấm để lật lại
                </span>
              </div>

              <div className="p-2.5 rounded-xl bg-black/40 border border-cyan-500/20 text-cyan-200 text-xs sm:text-sm font-semibold">
                <RichLessonContent content={card.backAnswer} />
              </div>

              <div className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                <RichLessonContent content={card.backMethod} />
              </div>
            </div>

            <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1.5 border-t border-white/5">
              <span>Đồng bộ từ kho bài giảng đã xuất bản</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveLessonId(card.lessonId);
                  navigateTo('lesson-detail', { lessonId: card.lessonId });
                }}
                className="text-cyan-300 hover:underline font-semibold cursor-pointer"
              >
                Mở bài giảng →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
