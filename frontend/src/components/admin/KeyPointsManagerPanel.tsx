import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2, Image as ImageIcon, CheckCircle2, AlertCircle } from 'lucide-react';
import { Lesson, LessonKeyPoint, Subject } from '../../types';
import { curriculumApi } from '../../services/curriculumApi';
import { LESSON_KEY_POINTS } from '../../data/curriculum/lessonKeyPoints';
import { InfoTooltip } from '../common/InfoTooltip';

interface KeyPointsManagerPanelProps {
  subjects: Subject[];
  lessons: Lesson[];
}

/**
 * KeyPointsManagerPanel — Giao diện QTND quản lý Kiến thức trọng tâm chi tiết
 * và Hình ảnh minh họa (có nguồn internet) cho từng bài giảng, đồng bộ trực tiếp
 * qua Backend Laravel (`/api/curriculum/admin/lessons/{id}/key-points`) sang trang học sinh.
 */
export const KeyPointsManagerPanel: React.FC<KeyPointsManagerPanelProps> = ({
  subjects,
  lessons
}) => {
  const [selectedSubject, setSelectedSubject] = useState<string>(subjects[0]?.id || 'toan');
  const filteredLessons = lessons.filter(l => l.subjectId === selectedSubject && l.grade === 12);
  const [selectedLessonId, setSelectedLessonId] = useState<string>(filteredLessons[0]?.id || '');

  const [items, setItems] = useState<LessonKeyPoint[]>([]);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const first = lessons.find(l => l.subjectId === selectedSubject && l.grade === 12);
    if (first && !filteredLessons.some(l => l.id === selectedLessonId)) {
      setSelectedLessonId(first.id);
    }
  }, [selectedSubject]);

  useEffect(() => {
    if (!selectedLessonId) return;
    let active = true;
    setItems(LESSON_KEY_POINTS[selectedLessonId] || []);
    void curriculumApi.getLessonKeyPoints(selectedLessonId).then(res => {
      if (active && res.items && res.items.length > 0) setItems(res.items);
    }).catch(() => {});
    return () => { active = false; };
  }, [selectedLessonId]);

  const handleAddPoint = () => {
    const nextOrder = items.length + 1;
    setItems(prev => [
      ...prev,
      {
        id: `${selectedLessonId}_KP_${Date.now()}`,
        order: nextOrder,
        title: `Đầu mục kiến thức ${nextOrder}`,
        category: 'khai_niem',
        content: '',
        videoTimestampSec: 0
      }
    ]);
  };

  const handleUpdate = (idx: number, patch: Partial<LessonKeyPoint>) => {
    setItems(prev => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const handleUpdateImage = (idx: number, field: 'url' | 'caption' | 'sourceName' | 'sourceUrl', value: string) => {
    setItems(prev =>
      prev.map((it, i) => {
        if (i !== idx) return it;
        const curr = it.image || { url: '', caption: '', sourceName: '', sourceUrl: '' };
        return { ...it, image: { ...curr, [field]: value } };
      })
    );
  };

  const handleSave = async () => {
    if (!selectedLessonId || saving) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await curriculumApi.saveLessonKeyPoints(selectedLessonId, items);
      setItems(res.items);
      setStatusMsg({ type: 'ok', text: 'Đã lưu và đồng bộ kiến thức trọng tâm sang giao diện học sinh!' });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Không thể lưu dữ liệu. Vui lòng kiểm tra quyền QTND và kết nối Backend.'
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="p-4 rounded-xl cosmic-card border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedSubject}
            onChange={e => setSelectedSubject(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0c1126] border border-white/15 text-xs text-white"
          >
            {subjects.map(s => (
              <option key={s.id} value={s.id}>{s.name} 12</option>
            ))}
          </select>

          <select
            value={selectedLessonId}
            onChange={e => setSelectedLessonId(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0c1126] border border-white/15 text-xs text-white max-w-md"
          >
            {filteredLessons.map(l => (
              <option key={l.id} value={l.id}>{l.title}</option>
            ))}
          </select>

          <InfoTooltip
            position="bottom"
            text="QTND thêm/chỉnh sửa các đầu mục kiến thức trọng tâm và gắn link ảnh minh họa từ nguồn internet uy tín (ghi rõ nguồn). Sau khi bấm Lưu, dữ liệu được lưu bảo mật tại Backend và đồng bộ ngay sang trang học sinh."
          />
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAddPoint}
            className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-semibold text-white flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Thêm đầu mục</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Đang đồng bộ...' : 'Lưu & Đồng Bộ Học Sinh'}</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-3 rounded-lg text-xs flex items-center gap-2 border ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200'
              : 'bg-rose-500/15 border-rose-500/35 text-rose-200'
          }`}
        >
          {statusMsg.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      <div className="space-y-3">
        {items.map((kp, idx) => (
          <div key={kp.id} className="p-4 rounded-xl cosmic-card border border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 text-xs font-bold">#{idx + 1}</span>
                <input
                  type="text"
                  value={kp.title}
                  onChange={e => handleUpdate(idx, { title: e.target.value })}
                  placeholder="Tiêu đề đầu mục kiến thức..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#0a0f25] border border-white/15 text-xs font-semibold text-white"
                />
                <select
                  value={kp.category}
                  onChange={e => handleUpdate(idx, { category: e.target.value as LessonKeyPoint['category'] })}
                  className="px-2.5 py-1.5 rounded-lg bg-[#0a0f25] border border-white/15 text-xs text-slate-200"
                >
                  <option value="khai_niem">Khái niệm</option>
                  <option value="cong_thuc">Công thức</option>
                  <option value="phuong_phap">Phương pháp</option>
                  <option value="vi_du">Ví dụ</option>
                  <option value="luu_y">Lưu ý</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => setItems(prev => prev.filter((_, i) => i !== idx))}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                title="Xóa đầu mục"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <textarea
              rows={3}
              value={kp.content}
              onChange={e => handleUpdate(idx, { content: e.target.value })}
              placeholder="Nội dung chi tiết (hỗ trợ Markdown & công thức LaTeX $...$)..."
              className="w-full p-2.5 rounded-lg bg-[#0a0f25] border border-white/15 text-xs text-slate-100"
            />

            {/* Quản lý hình ảnh minh họa link ngoài + ghi rõ nguồn */}
            <div className="p-3 rounded-lg bg-[#090d20] border border-white/10 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Hình ảnh minh họa (Link trực tiếp từ nguồn Internet)</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <input
                  type="url"
                  value={kp.image?.url || ''}
                  onChange={e => handleUpdateImage(idx, 'url', e.target.value)}
                  placeholder="Link ảnh trực tiếp (https://...)"
                  className="px-2.5 py-1.5 rounded-lg bg-[#0d142c] border border-white/15 text-xs text-white"
                />
                <input
                  type="text"
                  value={kp.image?.caption || ''}
                  onChange={e => handleUpdateImage(idx, 'caption', e.target.value)}
                  placeholder="Chú thích hình ảnh..."
                  className="px-2.5 py-1.5 rounded-lg bg-[#0d142c] border border-white/15 text-xs text-white"
                />
                <input
                  type="text"
                  value={kp.image?.sourceName || ''}
                  onChange={e => handleUpdateImage(idx, 'sourceName', e.target.value)}
                  placeholder="Tên nguồn (VD: Wikimedia Commons, OpenStax...)"
                  className="px-2.5 py-1.5 rounded-lg bg-[#0d142c] border border-white/15 text-xs text-white"
                />
                <input
                  type="url"
                  value={kp.image?.sourceUrl || ''}
                  onChange={e => handleUpdateImage(idx, 'sourceUrl', e.target.value)}
                  placeholder="Link trang nguồn gốc (https://...)"
                  className="px-2.5 py-1.5 rounded-lg bg-[#0d142c] border border-white/15 text-xs text-white"
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
