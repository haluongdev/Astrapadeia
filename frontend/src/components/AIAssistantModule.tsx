import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Send,
  Sparkles,
  Plus,
  ThumbsUp,
  ThumbsDown,
  AlertTriangle,
  BookOpen,
  ShieldAlert,
  Image as ImageIcon,
  Mic,
  Square,
  Trash2,
  ExternalLink,
  MessageSquare,
  Globe,
  Headphones,
  FileQuestion,
  X,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { aiApi, AIStatusResponse } from '../services/aiApi';
import { API_BASE_URL } from '../services/http/apiClient';
import { findStrictRagMatches, generateFastNaturalAiReply, normalizeStudentQuery } from '../services/fastAiEngine';
import { RichLessonContent } from './common/RichLessonContent';
import { InfoTooltip } from './common/InfoTooltip';
import { AIChatMessage, AIChatTaskSession, Question } from '../types';

interface AIAssistantModuleProps {
  onOpenVIPModal: () => void;
  injectedQuestion?: Question | null;
  onClearInjectedQuestion?: () => void;
}

/** Danh sách nhóm tác vụ học tập nhanh (Task kiểu Gemini) */
const AI_TASK_PRESETS: Array<{
  id: AIChatTaskSession['category'];
  label: string;
  icon: React.ElementType;
  prompt: string;
}> = [
  {
    id: 'homework',
    label: 'Giải bài tập từng bước',
    icon: FileQuestion,
    prompt: 'Hướng dẫn mình phương pháp xét tính đơn điệu và tìm cực trị của hàm số bậc 3 từng bước dễ hiểu.'
  },
  {
    id: 'image_solve',
    label: 'Giải bài từ hình ảnh',
    icon: ImageIcon,
    prompt: 'Mình muốn gửi ảnh bài tập để Trợ lý Astrapeidia đọc đề và giải thích từng bước.'
  },
  {
    id: 'english_speaking',
    label: 'Luyện nói & Ngữ pháp Anh',
    icon: Headphones,
    prompt: 'Hãy giúp mình phân biệt Past Simple và Past Continuous kèm 3 ví dụ và bài luyện nói ngắn.'
  },
  {
    id: 'exam_prep',
    label: 'Ôn thi & Mở rộng kiến thức',
    icon: Globe,
    prompt: 'Tổng hợp các công thức trọng tâm chương Oxyz và những lỗi sai thí sinh hay gặp nhất khi đi thi.'
  }
];

const WELCOME_MSG: AIChatMessage = {
  id: 'welcome-astrapeidia',
  role: 'assistant',
  content:
    'Xin chào! Mình là **Trợ lý AI Astrapeidia** (vận hành trên nền tảng **Gemini 4 Hydrogen**). Bạn có thể nhập câu hỏi tự nhiên, **tải ảnh bài tập** hoặc **ghi âm giọng nói** (hỗ trợ cả luyện nói Tiếng Anh). Mình ưu tiên tra cứu kho tri thức đã duyệt và tự động tìm nguồn giáo dục chính thống khi cần mở rộng.',
  timestamp: 'Sẵn sàng',
  sourceTier: 'internal_rag'
};

/** Nén ảnh phía client về tối đa 800px (chất lượng 0.68, < 120KB) để xử lý siêu nhanh, không quá tải */
async function compressImageToBase64(file: File): Promise<{ base64: string; mime: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ảnh không hợp lệ.'));
      img.onload = () => {
        const maxSide = 800;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const ratio = Math.min(maxSide / width, maxSide / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ base64: String(reader.result || ''), mime: file.type || 'image/jpeg' });
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.68);
        resolve({ base64: dataUrl, mime: 'image/jpeg' });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const AIAssistantModule: React.FC<AIAssistantModuleProps> = ({
  onOpenVIPModal,
  injectedQuestion,
  onClearInjectedQuestion
}) => {
  const {
    currentUser,
    chapters,
    lessons,
    questions,
    aiDailyUsage,
    maxAIDailyUsage,
    rateAIMessage,
    reportAIMessage
  } = useApp();

  const storageKey = `astrapeidia_ai_tasks_${currentUser.id}`;

  // Quản lý danh sách các phiên chat (Task hỏi kiểu Gemini)
  const [sessions, setSessions] = useState<AIChatTaskSession[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Bỏ qua lỗi đọc localStorage
    }
    return [
      {
        id: 'task-default',
        title: 'Hỏi đáp học tập mới',
        category: 'general',
        createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        updatedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        messages: [WELCOME_MSG]
      }
    ];
  });

  const [activeSessionId, setActiveSessionId] = useState<string>(() => sessions[0]?.id || 'task-default');
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(true);
  const [inputPrompt, setInputPrompt] = useState<string>('');
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [thinkingProgress, setThinkingProgress] = useState<number>(0);
  const [thinkingStage, setThinkingStage] = useState<string>('');
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [aiStatus, setAiStatus] = useState<AIStatusResponse | null>(null);

  // State đính kèm Hình ảnh & Âm thanh (nhẹ, không lưu raw base64 vào localStorage)
  const [attachedImage, setAttachedImage] = useState<{ base64: string; mime: string; name: string } | null>(null);
  const [attachedAudio, setAttachedAudio] = useState<{ base64: string; mime: string; previewUrl: string; durationSec: number; transcript?: string } | null>(null);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [recordSeconds, setRecordSeconds] = useState<number>(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<any>(null);
  const speechTranscriptRef = useRef<string>('');
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];
  const isLimitReached = aiDailyUsage >= maxAIDailyUsage;

  // Lưu lịch sử phiên chat cục bộ (loại bỏ chuỗi base64 ảnh/âm thanh để không bao giờ quá tải localStorage)
  useEffect(() => {
    try {
      const lightweight = sessions.slice(0, 15).map(s => ({
        ...s,
        messages: s.messages.slice(-40).map(m => ({
          ...m,
          attachmentPreviewUrl: m.attachmentPreviewUrl?.startsWith('data:') ? null : m.attachmentPreviewUrl,
        })),
      }));
      localStorage.setItem(storageKey, JSON.stringify(lightweight));
    } catch {
      // Bỏ qua nếu bộ nhớ đầy
    }
  }, [sessions, storageKey]);

  // Cuộn mượt xuống tin nhắn mới nhất bên trong khung chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeSession?.messages.length, isGenerating]);

  // Kiểm tra trạng thái AI Service từ backend
  useEffect(() => {
    if (currentUser.id === 'guest') return;
    let active = true;
    void aiApi
      .status()
      .then(res => {
        if (active) setAiStatus(res);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser.id]);

  // Tạo cuộc trò chuyện (Task) mới
  const handleCreateTask = (category: AIChatTaskSession['category'] = 'general', presetTitle?: string) => {
    const newId = `task-${Date.now()}`;
    const now = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const newSession: AIChatTaskSession = {
      id: newId,
      title: presetTitle || 'Cuộc trò chuyện mới',
      category,
      createdAt: now,
      updatedAt: now,
      messages: [WELCOME_MSG]
    };
    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newId);
    setAttachedImage(null);
    setAttachedAudio(null);
  };

  const handleDeleteTask = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSessions(prev => {
      const next = prev.filter(s => s.id !== id);
      if (next.length === 0) {
        const fallback: AIChatTaskSession = {
          id: `task-${Date.now()}`,
          title: 'Hỏi đáp học tập mới',
          category: 'general',
          createdAt: 'Vừa xong',
          updatedAt: 'Vừa xong',
          messages: [WELCOME_MSG]
        };
        setActiveSessionId(fallback.id);
        return [fallback];
      }
      if (id === activeSessionId) {
        setActiveSessionId(next[0].id);
      }
      return next;
    });
  };

  // Xử lý chọn tệp hình ảnh
  const handleSelectImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAiNotice('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP).');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setAiNotice('Ảnh vượt quá 6MB, vui lòng chọn ảnh nhẹ hơn.');
      return;
    }
    try {
      const { base64, mime } = await compressImageToBase64(file);
      setAttachedImage({ base64, mime, name: file.name });
      setAiNotice(null);
    } catch (err) {
      setAiNotice(err instanceof Error ? err.message : 'Không thể xử lý hình ảnh.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Bắt đầu / dừng ghi âm giọng nói nhẹ (24kbps, tối đa 25s + Web Speech API chuyển lời nói thành chữ tức thì)
  const handleToggleRecord = async () => {
    if (isRecording) {
      try { speechRecRef.current?.stop(); } catch {}
      try { mediaRecorderRef.current?.stop(); } catch {}
      setIsRecording(false);
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setAiNotice('Trình duyệt hiện tại không hỗ trợ ghi âm micro.');
      return;
    }

    try {
      speechTranscriptRef.current = '';
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const rec = new SpeechRec();
          rec.lang = 'vi-VN';
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (event: any) => {
            let text = '';
            for (let i = 0; i < event.results.length; i++) {
              text += event.results[i][0].transcript + ' ';
            }
            speechTranscriptRef.current = text.trim();
          };
          rec.start();
          speechRecRef.current = rec;
        } catch {
          // Tiếp tục ghi âm bình thường nếu trình duyệt không bật SpeechRecognition
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm';
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 });
      audioChunksRef.current = [];

      recorder.ondataavailable = ev => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        const previewUrl = URL.createObjectURL(blob);
        const transcript = speechTranscriptRef.current;
        if (transcript && !inputPrompt.trim()) {
          setInputPrompt(transcript);
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          setAttachedAudio({
            base64: String(reader.result || ''),
            mime: mimeType.split(';')[0],
            previewUrl,
            durationSec: Math.max(1, recordSeconds),
            transcript,
          });
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      setRecordSeconds(0);
      setIsRecording(true);
      recorder.start();
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds(prev => {
          if (prev >= 24) {
            try { speechRecRef.current?.stop(); } catch {}
            recorder.stop();
            setIsRecording(false);
            if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
            return 25;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setAiNotice('Không thể truy cập micro. Vui lòng cấp quyền micro trên trình duyệt.');
    }
  };

  // Gửi tin nhắn (văn bản / hình ảnh / âm thanh) tới Gemini 4 Hydrogen
  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? inputPrompt).trim();
    const hasMedia = Boolean(attachedImage || attachedAudio);
    if ((!text && !hasMedia) || isGenerating) return;

    if (isLimitReached) {
      onOpenVIPModal();
      return;
    }

    const now = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const userMsg: AIChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: text || (attachedImage ? 'Hãy phân tích và giải chi tiết bài tập trong hình ảnh này.' : 'Hãy nghe đoạn ghi âm và hỗ trợ giúp mình.'),
      timestamp: now,
      attachmentType: attachedImage ? 'image' : attachedAudio ? 'audio' : null,
      attachmentPreviewUrl: attachedImage?.base64 || attachedAudio?.previewUrl || null,
      attachmentName: attachedImage?.name || (attachedAudio ? `Ghi âm (${attachedAudio.durationSec}s)` : null)
    };

    const currentImg = attachedImage;
    const currentAud = attachedAudio;

    setSessions(prev =>
      prev.map(s =>
        s.id === activeSession.id
          ? {
              ...s,
              title: s.messages.length <= 1 ? (userMsg.content.slice(0, 36) + (userMsg.content.length > 36 ? '...' : '')) : s.title,
              updatedAt: now,
              messages: [...s.messages, userMsg]
            }
          : s
      )
    );

    setInputPrompt('');
    setAttachedImage(null);
    setAttachedAudio(null);
    setIsGenerating(true);
    setThinkingProgress(18);
    setThinkingStage('Đang phân tích câu hỏi & chuẩn hóa ngôn ngữ tự nhiên...');
    setAiNotice(null);

    const waitMs = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms));

    try {
      let assistantMsg: AIChatMessage | null = null;

      await waitMs(140);
      setThinkingProgress(35);
      setThinkingStage('Đang phân tích toàn bộ ý định & ngữ nghĩa câu hỏi...');

      const combinedText = [userMsg.content, currentAud?.transcript].filter(Boolean).join(' ').trim();
      const normalized = normalizeStudentQuery(combinedText);
      // Tra cứu chính xác Chương/Bài & kiến thức trọng tâm cùng môn (không bao giờ lấy nhầm môn khác)
      const strictRag = !currentImg ? findStrictRagMatches(normalized, chapters, lessons) : { contextText: '', matchedTitles: [], topKps: [] };

      setThinkingProgress(62);
      setThinkingStage('Astrapeidia AI đang suy luận câu trả lời...');

      // 1. Ưu tiên gọi trực tiếp Fast AI LLM (Gemini API thật kèm lịch sử trò chuyện & Google Search Grounding)
      try {
        const controller = new AbortController();
        const timer = window.setTimeout(() => controller.abort(), 16000);
        const recentHistory = activeSession.messages
          .slice(-6)
          .map(m => ({ role: m.role, content: m.content }));
        try {
          const resp = await fetch(`${API_BASE_URL}/api/ai/fast-chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              message: combinedText || userMsg.content,
              ragContext: strictRag.contextText,
              imageBase64: currentImg?.base64 || '',
              imageMime: currentImg?.mime || 'image/jpeg',
              history: recentHistory,
            }),
          });
          if (resp.ok) {
            const data = await resp.json().catch(() => null);
            if (data?.ok && data?.reply) {
              setThinkingProgress(92);
              setThinkingStage('Đang kiểm tra công thức & hoàn thiện lời giải...');
              assistantMsg = {
                id: `ai-llm-${Date.now()}`,
                role: 'assistant',
                content: String(data.reply),
                timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
                sources: strictRag.matchedTitles,
                externalSources: Array.isArray(data.externalSources) ? data.externalSources : [],
                sourceTier: data.sourceTier || (strictRag.matchedTitles.length > 0 ? 'internal_rag' : 'official_edu'),
                accuracyWarning: data.accuracyWarning || null,
              };
            }
          }
        } finally {
          window.clearTimeout(timer);
        }
      } catch {
        // Fallback sang bộ phân tích ý định toàn câu phía client
      }

      // 2. Fallback thông minh khi offline hoặc Gemini API đang bận
      if (!assistantMsg) {
        setThinkingProgress(88);
        setThinkingStage('Đang tổng hợp lời giải & đối chiếu nguồn giáo dục chính thức...');
        const fastRes = generateFastNaturalAiReply({
          rawMessage: userMsg.content,
          chapters,
          lessons,
          questions,
          contextQuestion: injectedQuestion,
          hasImage: Boolean(currentImg),
          imageName: currentImg?.name,
          hasAudio: Boolean(currentAud),
          audioTranscript: currentAud?.transcript,
        });
        assistantMsg = {
          id: `ai-fast-${Date.now()}`,
          role: 'assistant',
          content: fastRes.reply,
          timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
          sources: fastRes.sources,
          externalSources: fastRes.externalSources,
          sourceTier: fastRes.sourceTier,
          accuracyWarning: fastRes.accuracyWarning,
        };
      }

      setThinkingProgress(100);
      setThinkingStage('Hoàn thành phân tích!');
      await waitMs(100);

      setSessions(prev =>
        prev.map(s =>
          s.id === activeSession.id
            ? { ...s, updatedAt: assistantMsg!.timestamp, messages: [...s.messages, assistantMsg!] }
            : s
        )
      );
      if (onClearInjectedQuestion) onClearInjectedQuestion();
    } catch (error) {
      setAiNotice(error instanceof Error ? error.message : 'Không thể xử lý yêu cầu AI. Vui lòng thử lại.');
    } finally {
      setIsGenerating(false);
      setThinkingProgress(0);
      setThinkingStage('');
    }
  };

  const modelLabel = aiStatus?.model || 'gemini-4-hydrogen';

  return (
    <div className="h-[calc(100dvh-5.5rem)] flex flex-col gap-3 overflow-hidden">
      {/* Thanh tiêu đề gọn gàng trên cùng — giữ logo hệ thống Astrapeidia */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl cosmic-card border border-indigo-500/25 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen(v => !v)}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 transition"
            title={sidebarOpen ? 'Thu gọn danh sách phiên chat' : 'Mở danh sách phiên chat'}
          >
            {sidebarOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
          </button>
          <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-600 via-purple-600 to-cyan-500 flex items-center justify-center shadow-md shrink-0">
            <Sparkles className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold text-white font-space truncate">
                Astrapeidia AI
              </h2>
              <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 font-mono text-[11px] border border-cyan-500/30">
                {modelLabel}
              </span>
              <InfoTooltip
                position="bottom"
                text="Trợ lý AI ưu tiên kho tài liệu đã duyệt. Nếu kho chưa có, hệ thống tự động tra cứu nguồn giáo dục chính thống và ghi rõ nguồn (kèm cảnh báo độ chính xác nếu là nguồn bên ngoài khác). Hỗ trợ hỏi bằng văn bản, hình ảnh và giọng nói."
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="px-3 py-1.5 rounded-lg bg-[#090d20] border border-white/10 text-xs">
            <span className="text-slate-400">Hạn mức: </span>
            <strong className={isLimitReached ? 'text-rose-400' : 'text-cyan-300'}>
              {aiDailyUsage}/{maxAIDailyUsage}
            </strong>
          </div>
          <button
            type="button"
            onClick={() => handleCreateTask('general')}
            className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Cuộc trò chuyện mới</span>
          </button>
        </div>
      </div>

      {/* Khung làm việc chính kiểu Gemini: Sidebar Task bên trái + Vùng hội thoại bên phải */}
      <div className="flex-1 flex gap-3 min-h-0 overflow-hidden">
        {/* Sidebar danh sách Task & Lịch sử trò chuyện */}
        {sidebarOpen && (
          <aside className="w-64 lg:w-72 shrink-0 rounded-xl cosmic-card border border-white/10 p-3 flex flex-col gap-3 overflow-y-auto hidden md:flex">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 mb-1.5">
                Tác vụ hỏi nhanh
              </div>
              <div className="space-y-1">
                {AI_TASK_PRESETS.map(preset => {
                  const Icon = preset.icon;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        handleCreateTask(preset.id, preset.label);
                        if (preset.id === 'image_solve') {
                          fileInputRef.current?.click();
                        } else {
                          setInputPrompt(preset.prompt);
                        }
                      }}
                      className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs text-slate-200 hover:bg-white/10 transition"
                    >
                      <Icon className="w-4 h-4 text-cyan-400 shrink-0" />
                      <span className="truncate font-medium">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="border-t border-white/10 pt-3 flex-1 min-h-0 flex flex-col">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 mb-1.5">
                Lịch sử phiên hỏi ({sessions.length})
              </div>
              <div className="space-y-1 overflow-y-auto flex-1 pr-1">
                {sessions.map(sess => {
                  const isActive = sess.id === activeSession.id;
                  return (
                    <div
                      key={sess.id}
                      onClick={() => setActiveSessionId(sess.id)}
                      className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg cursor-pointer text-xs transition ${
                        isActive
                          ? 'bg-indigo-600/25 border border-indigo-400/40 text-white font-semibold'
                          : 'text-slate-300 hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <MessageSquare className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                        <span className="truncate">{sess.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={e => handleDeleteTask(sess.id, e)}
                        className="opacity-0 group-hover:opacity-100 p-1 rounded hover:text-rose-400 text-slate-400 transition"
                        title="Xóa phiên này"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        )}

        {/* Khung Chat chính */}
        <section className="flex-1 min-w-0 rounded-xl cosmic-card border border-white/10 flex flex-col overflow-hidden">
          {/* Thông báo lỗi / ngữ cảnh ghim */}
          {(aiNotice || injectedQuestion) && (
            <div className="px-4 pt-3 space-y-2 shrink-0">
              {aiNotice && (
                <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between">
                  <span>{aiNotice}</span>
                  <button type="button" onClick={() => setAiNotice(null)} className="ml-2 hover:text-white">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {injectedQuestion && (
                <div className="p-2.5 rounded-lg bg-indigo-950/50 border border-cyan-400/30 flex items-center justify-between text-xs gap-2">
                  <div className="min-w-0">
                    <span className="font-bold text-cyan-300">Đang ghim câu hỏi: </span>
                    <span className="text-slate-200 truncate">{injectedQuestion.content}</span>
                  </div>
                  <button
                    type="button"
                    onClick={onClearInjectedQuestion}
                    className="px-2 py-1 rounded-md bg-white/10 text-slate-200 hover:text-white shrink-0"
                  >
                    Bỏ ghim
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Danh sách tin nhắn cuộn nội bộ */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {activeSession.messages.map(msg => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 max-w-3xl ${isUser ? 'ml-auto flex-row-reverse' : ''}`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                      isUser
                        ? 'bg-indigo-600 text-white'
                        : 'bg-gradient-to-tr from-indigo-600 to-cyan-600 text-white shadow-md'
                    }`}
                  >
                    {isUser ? 'Bạn' : <Sparkles className="w-4 h-4" />}
                  </div>

                  <div
                    className={`p-3.5 rounded-xl text-xs sm:text-sm leading-relaxed space-y-2.5 ${
                      isUser
                        ? 'bg-indigo-600 text-white rounded-tr-none'
                        : 'bg-[#0a0f24] border border-white/10 text-slate-200 rounded-tl-none'
                    }`}
                  >
                    {/* Hiển thị tệp đính kèm của học sinh */}
                    {msg.attachmentType === 'image' && msg.attachmentPreviewUrl && (
                      <img
                        src={msg.attachmentPreviewUrl}
                        alt={msg.attachmentName || 'Ảnh câu hỏi'}
                        className="max-h-52 rounded-lg border border-white/15 object-contain"
                      />
                    )}
                    {msg.attachmentType === 'audio' && msg.attachmentPreviewUrl && (
                      <audio controls src={msg.attachmentPreviewUrl} className="w-full max-w-xs h-9" />
                    )}

                    {isUser ? (
                      <div className="whitespace-pre-line">{msg.content}</div>
                    ) : (
                      <RichLessonContent content={msg.content} />
                    )}

                    {/* Cảnh báo độ chính xác nếu tài liệu đến từ nguồn internet không chính thống */}
                    {!isUser && msg.accuracyWarning && (
                      <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>{msg.accuracyWarning}</span>
                      </div>
                    )}

                    {/* Nguồn kho tri thức nội bộ đã duyệt */}
                    {!isUser && msg.sources && msg.sources.length > 0 && (
                      <div className="pt-2 border-t border-white/10 text-xs text-cyan-300 flex flex-wrap items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        <span className="font-semibold">Kho tri thức Astrapeidia:</span>
                        {msg.sources.map((s: any, idx: number) => (
                          <span key={idx} className="bg-white/5 px-2 py-0.5 rounded-md text-slate-200">
                            {typeof s === 'string' ? s : s?.title || String(s)}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Nguồn giáo dục chính thống / nguồn ngoài có URL cụ thể */}
                    {!isUser && msg.externalSources && msg.externalSources.length > 0 && (
                      <div className="pt-2 border-t border-white/10 text-xs space-y-1">
                        <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                          <Globe className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {msg.sourceTier === 'official_edu'
                              ? 'Nguồn giáo dục chính thống tham khảo:'
                              : 'Nguồn bên ngoài tham khảo (cần đối chiếu):'}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.externalSources.map((src, idx) => (
                            <a
                              key={idx}
                              href={src.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 text-cyan-300 border border-white/10"
                            >
                              <span className="truncate max-w-[200px]">{src.title || src.domain}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {!isUser && (
                      <div className="flex items-center justify-between pt-1 border-t border-white/5 text-[11px] text-slate-400">
                        <span>{msg.timestamp}</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => rateAIMessage(msg.id, 'helpful')}
                            className="p-1 rounded hover:text-emerald-400"
                            title="Hữu ích"
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => rateAIMessage(msg.id, 'not_helpful')}
                            className="p-1 rounded hover:text-rose-400"
                            title="Chưa hữu ích"
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              reportAIMessage(msg.id);
                              setAiNotice('Đã gửi báo cáo nội dung tới ban biên tập QTND.');
                            }}
                            className="p-1 rounded hover:text-amber-400"
                            title="Báo cáo nội dung chưa chính xác"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isGenerating && (
              <div className="flex items-start gap-3 max-w-lg animate-fadeIn">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-600 to-cyan-600 flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-white animate-pulse" />
                </div>
                <div className="flex-1 px-4 py-3 rounded-xl bg-[#0a0f24] border border-cyan-500/30 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-cyan-300 font-semibold">
                      {thinkingStage || 'Astrapeidia AI đang suy nghĩ & phân tích...'}
                    </span>
                    <span className="font-mono font-bold text-white shrink-0">
                      {thinkingProgress}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400 transition-all duration-200"
                      style={{ width: `${Math.max(8, thinkingProgress)}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Thanh nhập liệu đa phương thức (Văn bản + Tải ảnh + Ghi âm giọng nói) */}
          <div className="p-3 border-t border-white/10 bg-[#080c1f]/90 space-y-2 shrink-0">
            {/* Xem trước ảnh hoặc âm thanh đã đính kèm */}
            {(attachedImage || attachedAudio) && (
              <div className="flex flex-wrap items-center gap-2 px-1">
                {attachedImage && (
                  <div className="relative inline-flex items-center gap-2 p-1.5 rounded-lg bg-white/5 border border-cyan-500/30">
                    <img src={attachedImage.base64} alt="Preview" className="w-10 h-10 rounded object-cover" />
                    <span className="text-xs text-slate-200 max-w-[160px] truncate">{attachedImage.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachedImage(null)}
                      className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                {attachedAudio && (
                  <div className="inline-flex items-center gap-2 p-1.5 rounded-lg bg-white/5 border border-emerald-500/30">
                    <audio controls src={attachedAudio.previewUrl} className="h-8 w-44" />
                    <button
                      type="button"
                      onClick={() => setAttachedAudio(null)}
                      className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-end gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleSelectImage}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="p-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-cyan-300 border border-white/10 transition shrink-0"
                title="Tải ảnh bài tập / đồ thị để hỏi AI"
              >
                <ImageIcon className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleToggleRecord}
                className={`p-2.5 rounded-lg border transition shrink-0 flex items-center gap-1 ${
                  isRecording
                    ? 'bg-rose-600 text-white border-rose-400 animate-pulse'
                    : 'bg-white/5 hover:bg-white/10 text-slate-300 hover:text-emerald-300 border-white/10'
                }`}
                title={isRecording ? 'Dừng ghi âm' : 'Ghi âm giọng nói để hỏi (hỗ trợ Tiếng Anh & các môn)'}
              >
                {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {isRecording && <span className="text-xs font-mono">{recordSeconds}s</span>}
              </button>

              <textarea
                rows={1}
                value={inputPrompt}
                onChange={e => setInputPrompt(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder="Hỏi Astrapeidia AI bất kỳ bài tập THPT nào, hoặc đính kèm ảnh / ghi âm giọng nói..."
                className="flex-1 resize-none px-3.5 py-2.5 rounded-lg bg-[#0d132b] border border-white/15 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400 max-h-28"
              />

              <button
                type="button"
                onClick={() => void handleSend()}
                disabled={isGenerating || (!inputPrompt.trim() && !attachedImage && !attachedAudio)}
                className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-sm font-semibold flex items-center gap-1.5 transition shrink-0"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Gửi</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
