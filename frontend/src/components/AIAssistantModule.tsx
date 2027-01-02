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
  PanelLeftOpen,
  Target,
  PenTool,
  ChevronRight,
  ScanText,
  Copy,
  Check,
  Languages
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { hasActivePermission } from '../routes/screenRegistry';
import { getVipUpgradeCtaState } from '../utils/studentQtvSyncBatch3Helpers';
import { aiApi, AIChatRequestBody, AIChatResponse, AIHistoryItem, AIStatusResponse } from '../services/aiApi';
import { ApiError, formatApiError } from '../services/http/apiClient';
import { RichLessonContent } from './common/RichLessonContent';
import { InfoTooltip } from './common/InfoTooltip';
import { AIChatMessage, AIChatTaskSession, Question } from '../types';
import { SOCRATIC_HINT_LADDER, type SocraticHintLevel } from '../utils/studentPhase4Helpers';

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
    'Xin chào! Mình là **Trợ lý AI Astrapeidia**. Bạn có thể nhập câu hỏi tự nhiên, **tải ảnh bài tập** hoặc **ghi âm giọng nói** (hỗ trợ cả luyện nói Tiếng Anh). Mình ưu tiên tra cứu kho tài liệu đã kiểm duyệt của hệ thống và ghi rõ nguồn trích dẫn minh bạch.',
  timestamp: 'Sẵn sàng',
  sourceTier: 'internal_rag'
};

/**
 * Ổn định Markdown + LaTeX đang stream dở để tránh crash hoặc nháy lỗi đỏ KaTeX
 * khi một biểu thức `$ ... $`, `$$ ... $$`, inline code `` `...` `` hoặc code fence đang mở dở.
 */
function stabilizeStreamingMarkdown(raw: string): string {
  if (!raw) return '';
  let inFence: '```' | '~~~' | null = null;
  let inInlineCode = false;
  let mathMode: '$' | '$$' | null = null;
  let mathOpenPos = -1;

  const len = raw.length;
  for (let i = 0; i < len; i++) {
    const ch = raw[i];
    const atLineStart = i === 0 || raw[i - 1] === '\n';

    if (!inInlineCode && atLineStart) {
      if (raw.startsWith('```', i)) {
        inFence = inFence === '```' ? null : inFence === null ? '```' : inFence;
        i += 2;
        continue;
      }
      if (raw.startsWith('~~~', i)) {
        inFence = inFence === '~~~' ? null : inFence === null ? '~~~' : inFence;
        i += 2;
        continue;
      }
    }

    if (inFence !== null) {
      continue;
    }

    if (ch === '`') {
      inInlineCode = !inInlineCode;
      continue;
    }

    if (inInlineCode) {
      continue;
    }

    if (ch === '\\' && i + 1 < len) {
      i += 1;
      continue;
    }

    if (mathMode === '$' && ch === '\n' && raw[i + 1] === '\n') {
      mathMode = null;
      mathOpenPos = -1;
      continue;
    }

    if (ch === '$') {
      if (raw[i + 1] === '$') {
        if (mathMode === '$$') {
          mathMode = null;
          mathOpenPos = -1;
        } else if (mathMode === null) {
          mathMode = '$$';
          mathOpenPos = i;
        }
        i += 1;
      } else {
        if (mathMode === '$') {
          mathMode = null;
          mathOpenPos = -1;
        } else if (mathMode === null) {
          mathMode = '$';
          mathOpenPos = i;
        }
      }
    }
  }

  if (inFence !== null) {
    return `${raw}\n${inFence}`;
  }
  if (inInlineCode) {
    return `${raw}\``;
  }
  if (mathMode !== null && mathOpenPos >= 0) {
    const escaped = mathMode === '$$' ? '\\$\\$' : '\\$';
    return `${raw.slice(0, mathOpenPos)}${escaped}${raw.slice(mathOpenPos + mathMode.length)}`;
  }
  return raw;
}

function formatCitationPageLabel(pageStart?: number | null, pageEnd?: number | null): string | null {
  if (typeof pageStart !== 'number' || !Number.isFinite(pageStart) || pageStart < 1) {
    return null;
  }
  if (typeof pageEnd === 'number' && Number.isFinite(pageEnd) && pageEnd > pageStart) {
    return `Trang ${pageStart}–${pageEnd}`;
  }
  return `Trang ${pageStart}`;
}

function formatHistoryTimestamp(raw?: string): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
}

function buildSessionsFromServerHistory(items: AIHistoryItem[]): AIChatTaskSession[] {
  const bySession = new Map<string, AIChatMessage[]>();
  const firstUserTitle = new Map<string, string>();
  const firstTs = new Map<string, string>();
  const lastTs = new Map<string, string>();

  for (const row of items) {
    const sid = String(row.ma_phien || '').trim();
    if (!sid) continue;
    const ts = formatHistoryTimestamp(row.tao_luc);
    if (!firstTs.has(sid)) firstTs.set(sid, ts);
    lastTs.set(sid, ts);

    const isUser = row.ben_gui === 'hoc_sinh';
    if (isUser && !firstUserTitle.has(sid)) {
      const txt = String(row.noi_dung || '').trim();
      firstUserTitle.set(sid, txt.slice(0, 38) + (txt.length > 38 ? '...' : ''));
    }

    const msg: AIChatMessage = {
      id: `${isUser ? 'usr' : 'ai'}-${row.ma_tin_nhan}`,
      serverMessageId: row.ma_tin_nhan,
      role: isUser ? 'user' : 'assistant',
      content: String(row.noi_dung || ''),
      timestamp: ts,
      sources: Array.isArray(row.nguon_trich_dan) ? row.nguon_trich_dan : [],
      feedback: row.huu_ich === true ? 'helpful' : row.huu_ich === false ? 'not_helpful' : undefined,
      reported: Boolean(row.bao_cao_sai),
    };
    const list = bySession.get(sid) || [];
    list.push(msg);
    bySession.set(sid, list);
  }

  const built: AIChatTaskSession[] = [];
  for (const [sid, msgs] of bySession.entries()) {
    built.push({
      id: `srv-${sid}`,
      serverSessionId: sid,
      title: firstUserTitle.get(sid) || 'Phiên hỏi đáp đã lưu',
      category: 'general',
      createdAt: firstTs.get(sid) || '',
      updatedAt: lastTs.get(sid) || '',
      messages: [WELCOME_MSG, ...msgs],
    });
  }
  return built.reverse();
}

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
    systemConfig,
    aiDailyUsage,
    maxAIDailyUsage,
    syncAiQuota,
    rateAIMessage,
    reportAIMessage,
    navigateTo
  } = useApp();

  const canUseAi = hasActivePermission(currentUser, 'ai.self');
  const canUseVip = hasActivePermission(currentUser, 'vip.self');
  const vipCta = getVipUpgradeCtaState({
    enableVIPSale: systemConfig.enableVIPSale,
    isVip: currentUser.vipTier === 'vip',
    hasVipPermission: canUseVip,
    defaultLabel: 'Nâng cấp PRE để tăng lượt hỏi AI',
  });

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
  const [speechLang, setSpeechLang] = useState<'vi-VN' | 'en-US'>('vi-VN');
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const speechRecRef = useRef<any>(null);
  const speechTranscriptRef = useRef<string>('');
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const streamFlushTimerRef = useRef<number | null>(null);

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];
  const isLimitReached = aiDailyUsage >= maxAIDailyUsage;

  // Dọn sạch luồng SSE & timer nếu rời màn hình hoặc unmount để tránh rò rỉ bộ nhớ
  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
      streamAbortRef.current = null;
      if (streamFlushTimerRef.current !== null) {
        window.clearTimeout(streamFlushTimerRef.current);
        streamFlushTimerRef.current = null;
      }
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
    };
  }, []);

  // Dọn sạch RAM hội thoại & ngắt luồng SSE ngay khi phiên đổi sang tài khoản khác hoặc rơi về `guest` sau 401
  const prevAiUserIdRef = useRef<string>(currentUser.id);
  useEffect(() => {
    if (prevAiUserIdRef.current === currentUser.id) return;
    prevAiUserIdRef.current = currentUser.id;
    streamAbortRef.current?.abort();
    streamAbortRef.current = null;
    setIsGenerating(false);
    setAttachedImage(null);
    setAttachedAudio(null);
    setAiNotice(null);

    if (currentUser.id === 'guest' || currentUser.role === 'guest') {
      const freshDefault: AIChatTaskSession = {
        id: 'task-default',
        title: 'Hỏi đáp học tập mới',
        category: 'general',
        createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        updatedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        messages: [WELCOME_MSG],
      };
      setSessions([freshDefault]);
      setActiveSessionId(freshDefault.id);
      return;
    }

    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSessions(parsed);
          setActiveSessionId(parsed[0].id || 'task-default');
          return;
        }
      }
    } catch {
      // Ignore storage error
    }
    const fresh: AIChatTaskSession = {
      id: 'task-default',
      title: 'Hỏi đáp học tập mới',
      category: 'general',
      createdAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      updatedAt: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      messages: [WELCOME_MSG],
    };
    setSessions([fresh]);
    setActiveSessionId(fresh.id);
  }, [currentUser.id, currentUser.role, storageKey]);

  // Lưu lịch sử phiên chat cục bộ (loại bỏ chuỗi base64 ảnh/âm thanh và cờ isStreaming tạm thời)
  useEffect(() => {
    try {
      const lightweight = sessions.slice(0, 15).map(s => ({
        ...s,
        messages: s.messages
          .filter(m => !m.isStreaming || m.content.trim().length > 0)
          .slice(-40)
          .map(m => ({
            ...m,
            isStreaming: false,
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

  // Kiểm tra trạng thái AI Service & đồng bộ lịch sử hội thoại + hạn mức từ PostgreSQL
  useEffect(() => {
    if (currentUser.id === 'guest' || !canUseAi) {
      setAiStatus(null);
      return;
    }
    let active = true;

    void aiApi
      .status()
      .then(res => {
        if (!active) return;
        setAiStatus(res);
        if (res.quota) {
          syncAiQuota(res.quota.usedToday, res.quota.dailyLimit);
        }
      })
      .catch(() => {});

    void aiApi
      .history()
      .then(res => {
        if (!active) return;
        if (res.quota) {
          syncAiQuota(res.quota.usedToday, res.quota.dailyLimit);
        }
        if (Array.isArray(res.items) && res.items.length > 0) {
          const serverSessions = buildSessionsFromServerHistory(res.items);
          if (serverSessions.length > 0) {
            setSessions(prev => {
              const serverIds = new Set(serverSessions.map(s => s.serverSessionId));
              const localDrafts = prev.filter(
                s => !s.serverSessionId || !serverIds.has(s.serverSessionId)
              );
              const merged = [...serverSessions, ...localDrafts].slice(0, 15);
              return merged.length > 0 ? merged : prev;
            });
          }
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [currentUser.id, currentUser.vipTier, canUseAi]);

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
          rec.lang = speechLang;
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

  const handleCopyMessage = async (msgId: string, content: string) => {
    try {
      await navigator.clipboard.writeText(content);
      setCopiedMsgId(msgId);
      window.setTimeout(() => {
        setCopiedMsgId(prev => (prev === msgId ? null : prev));
      }, 1800);
    } catch {
      setAiNotice('Trình duyệt không cho phép sao chép tự động.');
    }
  };

  const handleStopStreaming = () => {
    streamAbortRef.current?.abort();
  };

  // Gửi tin nhắn (văn bản / hình ảnh / âm thanh / gợi ý Socratic 3 bước) qua True SSE Streaming (`POST /api/ai/chat/stream`),
  // tự động fallback sang `POST /api/ai/chat` nếu lỗi kết nối/5xx trước khi server lưu tin.
  const handleSend = async (overrideText?: string, hintLevel?: SocraticHintLevel) => {
    const text = (overrideText ?? inputPrompt).trim();
    const hasMedia = Boolean(attachedImage || attachedAudio);
    if ((!text && !hasMedia) || isGenerating) return;

    if (currentUser.id === 'guest') {
      setAiNotice('Vui lòng đăng nhập tài khoản học sinh để sử dụng Trợ lý AI và lưu lịch sử học tập.');
      return;
    }

    if (!canUseAi) {
      setAiNotice('Quyền sử dụng Trợ lý AI (ai.self) hiện đang bị Quản trị viên tạm tắt trên tài khoản của bạn.');
      return;
    }

    if (isLimitReached) {
      if (vipCta.disabled) {
        setAiNotice(
          `Bạn đã sử dụng hết ${maxAIDailyUsage} lượt hỏi AI hôm nay. ${vipCta.detailMessage || ''}`.trim()
        );
      } else {
        onOpenVIPModal();
      }
      return;
    }

    const now = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const targetSessionId = activeSession.id;
    const existingServerSessionId = activeSession.serverSessionId || undefined;
    const userMsg: AIChatMessage = {
      id: `usr-${Date.now()}`,
      role: 'user',
      content: text || (attachedImage ? 'Hãy phân tích và giải chi tiết bài tập trong hình ảnh này.' : 'Hãy nghe đoạn ghi âm và hỗ trợ giúp mình.'),
      timestamp: now,
      attachmentType: attachedImage ? 'image' : attachedAudio ? 'audio' : null,
      attachmentPreviewUrl: attachedImage?.base64 || attachedAudio?.previewUrl || null,
      attachmentName: attachedImage?.name || (attachedAudio ? `Ghi âm (${attachedAudio.durationSec}s)` : null),
      hintLevel,
    };
    const streamMsgId = `ai-stream-${Date.now()}`;
    const placeholderMsg: AIChatMessage = {
      id: streamMsgId,
      role: 'assistant',
      content: '',
      timestamp: now,
      isStreaming: true,
      sources: [],
      citations: [],
      hintLevel,
    };

    const currentImg = attachedImage;
    const currentAud = attachedAudio;

    setSessions(prev =>
      prev.map(s =>
        s.id === targetSessionId
          ? {
              ...s,
              title: s.messages.length <= 1 ? (userMsg.content.slice(0, 36) + (userMsg.content.length > 36 ? '...' : '')) : s.title,
              updatedAt: now,
              messages: [...s.messages, userMsg, placeholderMsg]
            }
          : s
      )
    );

    setInputPrompt('');
    setAttachedImage(null);
    setAttachedAudio(null);
    setIsGenerating(true);
    setThinkingProgress(25);
    setThinkingStage(
      hasMedia
        ? 'Đang đọc đề bài từ hình ảnh/âm thanh & truy xuất kho tri thức THPT...'
        : 'Đang truy xuất kho tri thức đã kiểm duyệt (RAG)...',
    );
    setAiNotice(null);

    streamAbortRef.current?.abort();
    const controller = new AbortController();
    streamAbortRef.current = controller;

    const combinedText = [text, currentAud?.transcript].filter(Boolean).join(' ').trim();
    const requestBody: AIChatRequestBody = {
      message: combinedText || userMsg.content,
      sessionId: existingServerSessionId,
      questionId: injectedQuestion?.id,
      subjectId: injectedQuestion?.subjectId,
      hintLevel,
      imageBase64: currentImg?.base64,
      imageMime: currentImg?.mime,
      audioBase64: currentAud?.base64,
      audioMime: currentAud?.mime,
      allowExternal: true,
    };

    let accumulatedText = '';
    let receivedAnyDelta = false;
    let receivedDone = false;
    let receivedServerError = false;

    const updatePlaceholder = (patch: Partial<AIChatMessage>) => {
      setSessions(prev =>
        prev.map(s =>
          s.id === targetSessionId
            ? {
                ...s,
                messages: s.messages.map(m => (m.id === streamMsgId ? { ...m, ...patch } : m)),
              }
            : s
        )
      );
    };

    const removePlaceholderIfEmpty = () => {
      setSessions(prev =>
        prev.map(s =>
          s.id === targetSessionId
            ? {
                ...s,
                messages: s.messages
                  .filter(m => !(m.id === streamMsgId && !m.content.trim()))
                  .map(m => (m.id === streamMsgId ? { ...m, isStreaming: false } : m)),
              }
            : s
        )
      );
    };

    const applyFinalResponse = (res: AIChatResponse) => {
      if (streamFlushTimerRef.current !== null) {
        window.clearTimeout(streamFlushTimerRef.current);
        streamFlushTimerRef.current = null;
      }
      if (res.quota) {
        syncAiQuota(res.quota.usedToday, res.quota.dailyLimit);
      }
      const doneTs = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const finalAssistantMsg: AIChatMessage = {
        id: `ai-${res.aiMessageId}`,
        serverMessageId: res.aiMessageId,
        role: 'assistant',
        content: String(res.reply || accumulatedText || ''),
        timestamp: doneTs,
        isStreaming: false,
        sources: Array.isArray(res.sources) ? res.sources : [],
        citations: Array.isArray(res.citations) ? res.citations : [],
        externalSources: Array.isArray(res.externalSources) ? res.externalSources : [],
        sourceTier: res.sourceTier,
        accuracyWarning: res.accuracyWarning ?? null,
        grounded: Boolean(res.grounded),
        confidenceScore: typeof res.confidenceScore === 'number' ? res.confidenceScore : null,
        isExamMode: Boolean(res.isExamMode),
        mode: res.mode,
        recommendations: res.recommendations ?? null,
        mediaExtraction: res.mediaExtraction ?? null,
        personalizationSummary: res.personalizationSummary ?? null,
        hintLevel: hintLevel ?? undefined,
      };

      setThinkingProgress(100);
      setThinkingStage('Hoàn thành phân tích!');

      setSessions(prev =>
        prev.map(s =>
          s.id === targetSessionId
            ? {
                ...s,
                serverSessionId: res.sessionId || s.serverSessionId,
                updatedAt: doneTs,
                messages: s.messages.map(m => {
                  if (m.id === userMsg.id && res.userMessageId) {
                    return { ...m, serverMessageId: res.userMessageId };
                  }
                  if (m.id === streamMsgId) {
                    return finalAssistantMsg;
                  }
                  return m;
                }),
              }
            : s
        )
      );
      if (onClearInjectedQuestion && (!hintLevel || hintLevel === 3)) {
        onClearInjectedQuestion();
      }
    };

    const scheduleDeltaFlush = () => {
      if (streamFlushTimerRef.current !== null) return;
      streamFlushTimerRef.current = window.setTimeout(() => {
        streamFlushTimerRef.current = null;
        updatePlaceholder({ content: accumulatedText, isStreaming: true });
      }, 40);
    };

    const handleFatalError = (error: unknown) => {
      removePlaceholderIfEmpty();
      if (error instanceof ApiError) {
        if (error.status === 401) {
          setAiNotice('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục hỏi Trợ lý AI.');
        } else if (error.status === 403 && error.code === 'AI_DAILY_QUOTA_EXCEEDED') {
          syncAiQuota(maxAIDailyUsage, maxAIDailyUsage);
          setAiNotice(
            vipCta.disabled
              ? `${error.message} ${vipCta.detailMessage || ''}`.trim()
              : error.message
          );
          if (!vipCta.disabled) {
            onOpenVIPModal();
          }
        } else {
          setAiNotice(formatApiError(error, error.message));
        }
      } else {
        setAiNotice(error instanceof Error ? error.message : 'Không thể xử lý yêu cầu AI. Vui lòng thử lại.');
      }
    };

    try {
      setThinkingProgress(45);
      setThinkingStage('Đang kết nối luồng phản hồi thời gian thực (SSE)...');

      await aiApi.streamChat(
        requestBody,
        {
          onCitations: citPayload => {
            setThinkingProgress(72);
            setThinkingStage('Đang sinh lời giải kèm trích dẫn nguồn...');
            updatePlaceholder({
              sources: Array.isArray(citPayload.sources) ? citPayload.sources : [],
              citations: Array.isArray(citPayload.citations) ? citPayload.citations : [],
              externalSources: Array.isArray(citPayload.externalSources) ? citPayload.externalSources : [],
              sourceTier: citPayload.sourceTier,
              accuracyWarning: citPayload.accuracyWarning ?? null,
              grounded: Boolean(citPayload.grounded),
              confidenceScore: typeof citPayload.confidenceScore === 'number' ? citPayload.confidenceScore : null,
              isExamMode: Boolean(citPayload.isExamMode),
            });
          },
          onDelta: deltaText => {
            if (!deltaText) return;
            receivedAnyDelta = true;
            accumulatedText += deltaText;
            scheduleDeltaFlush();
          },
          onDone: donePayload => {
            receivedDone = true;
            applyFinalResponse(donePayload);
          },
          onError: errPayload => {
            receivedServerError = true;
            if (streamFlushTimerRef.current !== null) {
              window.clearTimeout(streamFlushTimerRef.current);
              streamFlushTimerRef.current = null;
            }
            if (accumulatedText.trim()) {
              updatePlaceholder({ content: accumulatedText, isStreaming: false });
            } else {
              removePlaceholderIfEmpty();
            }
            setAiNotice(errPayload.message || 'Hệ thống AI gặp sự cố khi truyền dữ liệu.');
          },
        },
        controller.signal,
      );

      // Nếu luồng kết thúc bất thường mà chưa nhận `done` lẫn `error`
      if (!receivedDone && !receivedServerError && !controller.signal.aborted) {
        if (!receivedAnyDelta) {
          setThinkingProgress(65);
          setThinkingStage('Đang chuyển sang chế độ đồng bộ dự phòng...');
          const fallbackRes = await aiApi.chat(requestBody);
          applyFinalResponse(fallbackRes);
        } else {
          if (streamFlushTimerRef.current !== null) {
            window.clearTimeout(streamFlushTimerRef.current);
            streamFlushTimerRef.current = null;
          }
          updatePlaceholder({ content: accumulatedText, isStreaming: false });
          setAiNotice('Luồng phản hồi kết thúc sớm hơn dự kiến.');
        }
      }
    } catch (error) {
      const isAborted =
        controller.signal.aborted ||
        (error instanceof DOMException && error.name === 'AbortError') ||
        (error instanceof Error && error.name === 'AbortError');
      if (isAborted) {
        if (streamFlushTimerRef.current !== null) {
          window.clearTimeout(streamFlushTimerRef.current);
          streamFlushTimerRef.current = null;
        }
        if (accumulatedText.trim()) {
          updatePlaceholder({ content: accumulatedText, isStreaming: false });
        } else {
          removePlaceholderIfEmpty();
        }
        return;
      }

      // Chỉ fallback sang POST /api/ai/chat khi lỗi kết nối/5xx TRƯỚC khi nhận token và không phải lỗi 400/401/403/422
      const isNonRetryableClientError =
        error instanceof ApiError &&
        (error.status === 400 || error.status === 401 || error.status === 403 || error.status === 422);

      if (!isNonRetryableClientError && !receivedAnyDelta && !receivedDone && !receivedServerError) {
        try {
          setThinkingProgress(65);
          setThinkingStage('Luồng SSE gián đoạn — đang dùng chế độ dự phòng...');
          const fallbackRes = await aiApi.chat(requestBody);
          applyFinalResponse(fallbackRes);
          return;
        } catch (fallbackErr) {
          handleFatalError(fallbackErr);
          return;
        }
      }

      if (accumulatedText.trim()) {
        updatePlaceholder({ content: accumulatedText, isStreaming: false });
        setAiNotice('Kết nối luồng phản hồi bị gián đoạn giữa chừng. Nội dung đã nhận được giữ lại phía trên.');
      } else {
        handleFatalError(error);
      }
    } finally {
      if (streamFlushTimerRef.current !== null) {
        window.clearTimeout(streamFlushTimerRef.current);
        streamFlushTimerRef.current = null;
      }
      if (streamAbortRef.current === controller) {
        streamAbortRef.current = null;
      }
      setIsGenerating(false);
      setThinkingProgress(0);
      setThinkingStage('');
    }
  };

  const handleMessageFeedback = async (msg: AIChatMessage, feedback: 'helpful' | 'not_helpful') => {
    const serverId = msg.serverMessageId ?? undefined;
    setSessions(prev =>
      prev.map(s =>
        s.id === activeSession.id
          ? {
              ...s,
              messages: s.messages.map(m => (m.id === msg.id ? { ...m, feedback } : m)),
            }
          : s
      )
    );
    const saved = await rateAIMessage(msg.id, feedback, serverId);
    if (!saved && currentUser.id !== 'guest' && serverId) {
      setAiNotice('Không thể lưu đánh giá lên máy chủ. Vui lòng thử lại.');
    }
  };

  const handleMessageReport = async (msg: AIChatMessage) => {
    const serverId = msg.serverMessageId ?? undefined;
    setSessions(prev =>
      prev.map(s =>
        s.id === activeSession.id
          ? {
              ...s,
              messages: s.messages.map(m => (m.id === msg.id ? { ...m, reported: true } : m)),
            }
          : s
      )
    );
    const saved = await reportAIMessage(msg.id, serverId);
    setAiNotice(
      saved
        ? 'Đã ghi nhận báo cáo nội dung vào hệ thống để ban biên tập QTND kiểm tra.'
        : 'Đã đánh dấu báo cáo cục bộ (tin nhắn chưa gắn mã máy chủ).'
    );
  };

  const modelLabel = aiStatus?.model || (aiStatus?.mode === 'rag_local_demo' ? 'Local RAG' : 'RAG AI Tutor');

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
          {/* Thông báo quyền / lỗi / ngữ cảnh ghim */}
          {(!canUseAi || (isLimitReached && currentUser.vipTier !== 'vip') || aiNotice || injectedQuestion) && (
            <div className="px-4 pt-3 space-y-2 shrink-0">
              {!canUseAi && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2"
                >
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>
                    Quyền sử dụng Trợ lý AI (<span className="font-mono font-bold">ai.self</span>) hiện đang bị Quản trị viên tạm tắt trên vai trò của bạn.
                  </span>
                </div>
              )}
              {canUseAi && isLimitReached && currentUser.vipTier !== 'vip' && (
                <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Bạn đã dùng hết hạn mức {maxAIDailyUsage} lượt hỏi AI hôm nay.
                    {vipCta.detailMessage ? ` ${vipCta.detailMessage}` : ''}
                  </span>
                  <button
                    type="button"
                    disabled={vipCta.disabled}
                    onClick={onOpenVIPModal}
                    className="px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs disabled:opacity-55 disabled:cursor-not-allowed"
                  >
                    {vipCta.buttonLabel}
                  </button>
                </div>
              )}
              {aiNotice && (
                <div className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs flex items-center justify-between">
                  <span>{aiNotice}</span>
                  <button type="button" onClick={() => setAiNotice(null)} className="ml-2 hover:text-white">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {injectedQuestion && (
                <div className="p-3 rounded-xl bg-indigo-950/55 border border-cyan-400/35 space-y-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="font-bold text-cyan-300">Đang ghim câu hỏi: </span>
                      <span className="text-slate-200 line-clamp-2">{injectedQuestion.content}</span>
                    </div>
                    <button
                      type="button"
                      onClick={onClearInjectedQuestion}
                      className="px-2 py-1 rounded-md bg-white/10 text-slate-200 hover:text-white shrink-0 cursor-pointer"
                    >
                      Bỏ ghim
                    </button>
                  </div>

                  {/* Thang gợi ý sư phạm Socratic 3 bước (Phase 4) */}
                  <div className="pt-2 border-t border-white/10 space-y-1.5">
                    <div className="text-[11px] font-semibold text-cyan-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                      <span>Thang gợi ý từng bước (Socratic Hint Ladder):</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {SOCRATIC_HINT_LADDER.map(step => (
                        <button
                          key={step.level}
                          type="button"
                          disabled={isGenerating || !canUseAi}
                          onClick={() =>
                            void handleSend(
                              step.buildPrompt(injectedQuestion.content, injectedQuestion.topic),
                              step.level
                            )
                          }
                          title={step.description}
                          className={`text-left px-2.5 py-2 rounded-lg border transition disabled:opacity-45 cursor-pointer ${
                            step.level === 1
                              ? 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-400/35 text-cyan-100'
                              : step.level === 2
                              ? 'bg-indigo-500/15 hover:bg-indigo-500/25 border-indigo-400/35 text-indigo-100'
                              : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/35 text-emerald-100'
                          }`}
                        >
                          <div className="font-bold text-[11px] flex items-center justify-between gap-1">
                            <span>{step.shortLabel}</span>
                            <span className="font-mono text-[10px] opacity-80">L{step.level}</span>
                          </div>
                          <div className="text-[10px] text-slate-300 mt-0.5 line-clamp-1">{step.badge}</div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Danh sách tin nhắn cuộn nội bộ */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {activeSession.messages
              .filter(msg => !(msg.isStreaming && !msg.content && (!msg.citations || msg.citations.length === 0)))
              .map(msg => {
              const isUser = msg.role === 'user';
              const renderedContent = msg.isStreaming ? stabilizeStreamingMarkdown(msg.content) : msg.content;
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
                      <div className="space-y-1">
                        {renderedContent ? (
                          <RichLessonContent content={renderedContent} />
                        ) : msg.isStreaming ? (
                          <span className="text-xs text-cyan-300/90 italic">Đang viết câu trả lời...</span>
                        ) : null}
                        {msg.isStreaming && (
                          <span
                            className="inline-block w-2 h-4 align-middle bg-cyan-400/90 animate-pulse rounded-[1px]"
                            aria-label="Đang truyền nội dung"
                          />
                        )}
                      </div>
                    )}

                    {/* Badge Chế độ Phòng thi Socratic */}
                    {!isUser && msg.isExamMode && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-violet-500/15 border border-violet-400/35 text-violet-200 text-[11px] font-semibold">
                        <ShieldAlert className="w-3.5 h-3.5 text-violet-300 shrink-0" />
                        <span>Chế độ Phòng thi · Gợi ý Socratic (khóa nguồn ngoài)</span>
                      </div>
                    )}

                    {/* Badge Thang gợi ý Socratic 3 bước */}
                    {!isUser && msg.hintLevel && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-[11px] font-semibold">
                        <Sparkles className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                        <span>
                          {msg.hintLevel === 1
                            ? 'Socratic Bước 1 · Nhắc công thức & định lý'
                            : msg.hintLevel === 2
                            ? 'Socratic Bước 2 · Gợi ý bước giải đầu tiên'
                            : msg.isExamMode
                            ? 'Socratic Bước 2 · Đang trong ca thi (khóa đáp án cuối)'
                            : 'Socratic Bước 3 · Giải thích lỗi sai chi tiết'}
                        </span>
                      </div>
                    )}

                    {/* Badge Cá nhân hóa theo điểm yếu tien_do_chu_de */}
                    {!isUser && msg.personalizationSummary && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 text-[11px] font-medium">
                        <Target className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                        <span>Cá nhân hóa · {msg.personalizationSummary}</span>
                      </div>
                    )}

                    {/* Hộp thu gọn đề bài AI đã trích xuất từ Ảnh / Âm thanh (Bước 1) */}
                    {!isUser && msg.mediaExtraction && (msg.mediaExtraction.extractedText || msg.mediaExtraction.visualContext) && (
                      <details className="rounded-lg bg-white/[0.04] border border-cyan-500/25 px-2.5 py-2 text-[11px] text-slate-300">
                        <summary className="cursor-pointer select-none font-semibold text-cyan-300 flex items-center gap-1.5">
                          <ScanText className="w-3.5 h-3.5 shrink-0" />
                          <span>Đề bài AI đã đọc từ ảnh / âm thanh</span>
                          {msg.mediaExtraction.detectedSubject && (
                            <span className="ml-auto px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-200 font-mono text-[10px]">
                              {msg.mediaExtraction.detectedSubject}
                            </span>
                          )}
                        </summary>
                        <div className="mt-2 pt-2 border-t border-white/10 space-y-1.5">
                          {msg.mediaExtraction.extractedText && (
                            <div className="text-slate-200">
                              <RichLessonContent content={msg.mediaExtraction.extractedText} />
                            </div>
                          )}
                          {msg.mediaExtraction.visualContext && (
                            <p className="text-slate-400 italic">
                              Mô tả hình ảnh/đồ thị: {msg.mediaExtraction.visualContext}
                            </p>
                          )}
                        </div>
                      </details>
                    )}

                    {/* Cảnh báo độ chính xác nếu tài liệu đến từ nguồn internet không chính thống */}
                    {!isUser && msg.accuracyWarning && (
                      <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                        <span>{msg.accuracyWarning}</span>
                      </div>
                    )}

                    {/* Trích dẫn chi tiết từ Kho tri thức RAG đã kiểm duyệt */}
                    {!isUser && msg.citations && msg.citations.length > 0 ? (
                      <div className="pt-2 border-t border-white/10 text-xs space-y-1.5">
                        <div className="flex items-center gap-1.5 font-semibold text-cyan-300">
                          <BookOpen className="w-3.5 h-3.5 shrink-0" />
                          <span>Kho tri thức Astrapeidia ({msg.citations.length} trích dẫn):</span>
                          {typeof msg.confidenceScore === 'number' && msg.confidenceScore > 0 && (
                            <span className="ml-auto text-[10px] font-mono text-emerald-300 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/25">
                              Độ khớp {Math.round(msg.confidenceScore * 100)}%
                            </span>
                          )}
                        </div>
                        <div className="space-y-1">
                          {msg.citations.map((cit, idx) => {
                            const pageLabel = formatCitationPageLabel(cit.page_start, cit.page_end);
                            const heading =
                              typeof cit.section_heading === 'string' &&
                              cit.section_heading.trim() &&
                              cit.section_heading.trim().toLowerCase() !== 'general content'
                                ? cit.section_heading.trim()
                                : null;
                            return (
                              <div
                                key={`${cit.ma_tai_lieu}-${cit.thu_tu_doan ?? idx}`}
                                className="p-2 rounded-lg bg-white/5 border border-white/10 text-[11px] space-y-1"
                              >
                                <div className="flex items-center justify-between gap-2 text-cyan-200 font-semibold">
                                  <span className="truncate">
                                    [{idx + 1}] {cit.ten_tai_lieu || cit.ma_tai_lieu}
                                    {typeof cit.thu_tu_doan === 'number' ? ` · Đoạn #${cit.thu_tu_doan + 1}` : ''}
                                  </span>
                                  {typeof cit.diem === 'number' && (
                                    <span className="font-mono text-[10px] text-slate-400 shrink-0">
                                      {Math.round(cit.diem * 100)}%
                                    </span>
                                  )}
                                </div>
                                {(heading || pageLabel) && (
                                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                    {heading && (
                                      <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 border border-indigo-400/30 text-indigo-200 max-w-full truncate">
                                        {heading}
                                      </span>
                                    )}
                                    {pageLabel && (
                                      <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 font-mono shrink-0">
                                        {pageLabel}
                                      </span>
                                    )}
                                  </div>
                                )}
                                {cit.trich_doan && (
                                  <p className="text-slate-300/90 line-clamp-2">{cit.trich_doan}</p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : !isUser && msg.sources && msg.sources.length > 0 ? (
                      <div className="pt-2 border-t border-white/10 text-xs text-cyan-300 flex flex-wrap items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 shrink-0" />
                        <span className="font-semibold">Kho tri thức Astrapeidia:</span>
                        {msg.sources.map((s: any, idx: number) => (
                          <span key={idx} className="bg-white/5 px-2 py-0.5 rounded-md text-slate-200">
                            {typeof s === 'string' ? s : s?.title || String(s)}
                          </span>
                        ))}
                      </div>
                    ) : null}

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

                    {/* Gợi ý Bài giảng & Chủ đề luyện tập bám dữ liệu PostgreSQL thật (ẩn trong phòng thi) */}
                    {!isUser &&
                      !msg.isExamMode &&
                      !msg.isStreaming &&
                      msg.recommendations &&
                      ((msg.recommendations.lessons?.length ?? 0) > 0 ||
                        (msg.recommendations.practiceTopics?.length ?? 0) > 0) && (
                        <div className="pt-2 border-t border-white/10 text-xs space-y-2">
                          <div className="flex items-center gap-1.5 font-semibold text-indigo-300">
                            <Target className="w-3.5 h-3.5 shrink-0" />
                            <span>Gợi ý học tiếp &amp; luyện tập bám lộ trình của bạn:</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(msg.recommendations.lessons ?? []).map(lessonRec => (
                              <button
                                key={`rec-les-${lessonRec.lessonId}`}
                                type="button"
                                onClick={() =>
                                  navigateTo('lesson-detail', {
                                    lessonId: lessonRec.lessonId,
                                  })
                                }
                                className="text-left p-2.5 rounded-lg bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-400/25 transition flex items-start justify-between gap-2 cursor-pointer"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-indigo-300">
                                    <BookOpen className="w-3 h-3 shrink-0" />
                                    <span>Bài giảng · {lessonRec.subjectName}</span>
                                    {lessonRec.durationMinutes ? (
                                      <span className="text-slate-400 font-mono">
                                        {lessonRec.durationMinutes}p
                                      </span>
                                    ) : null}
                                  </div>
                                  <div className="text-xs font-semibold text-white line-clamp-1">
                                    {lessonRec.title}
                                  </div>
                                  <div className="text-[11px] text-slate-400 line-clamp-1">
                                    {lessonRec.reason}
                                  </div>
                                </div>
                                <ChevronRight className="w-4 h-4 text-indigo-300 shrink-0 mt-1" />
                              </button>
                            ))}

                            {(msg.recommendations.practiceTopics ?? []).map(pracRec => (
                              <button
                                key={`rec-prac-${pracRec.topicId}`}
                                type="button"
                                onClick={() =>
                                  navigateTo('practice-setup', {
                                    subjectId: pracRec.subjectId,
                                    topicId: pracRec.topicId,
                                  })
                                }
                                className="text-left p-2.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-400/25 transition flex items-start justify-between gap-2 cursor-pointer"
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-300">
                                    <PenTool className="w-3 h-3 shrink-0" />
                                    <span>Luyện tập · {pracRec.subjectName}</span>
                                    <span className="text-slate-400 font-mono">
                                      {pracRec.availableQuestions} câu
                                    </span>
                                  </div>
                                  <div className="text-xs font-semibold text-white line-clamp-1">
                                    {pracRec.topicName}
                                  </div>
                                  <div className="text-[11px] text-slate-400 line-clamp-1">
                                    {pracRec.reason}
                                  </div>
                                </div>
                                <ChevronRight className="w-4 h-4 text-emerald-300 shrink-0 mt-1" />
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                    {!isUser && !msg.isStreaming && (
                      <div className="flex items-center justify-between pt-1 border-t border-white/5 text-[11px] text-slate-400">
                        <span>{msg.timestamp}</span>
                        {msg.id !== WELCOME_MSG.id && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleMessageFeedback(msg, 'helpful')}
                              className={`p-1 rounded transition ${
                                msg.feedback === 'helpful'
                                  ? 'text-emerald-400 bg-emerald-500/15'
                                  : 'hover:text-emerald-400'
                              }`}
                              title="Hữu ích"
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleMessageFeedback(msg, 'not_helpful')}
                              className={`p-1 rounded transition ${
                                msg.feedback === 'not_helpful'
                                  ? 'text-rose-400 bg-rose-500/15'
                                  : 'hover:text-rose-400'
                              }`}
                              title="Chưa hữu ích"
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyMessage(msg.id, msg.content)}
                              className="p-1 rounded hover:text-cyan-300 inline-flex items-center gap-1 transition"
                              title="Sao chép lời giải"
                            >
                              {copiedMsgId === msg.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-[10px] text-emerald-300">Đã chép</span>
                                </>
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleMessageReport(msg)}
                              className={`p-1 rounded transition ${
                                msg.reported
                                  ? 'text-amber-400 bg-amber-500/15'
                                  : 'hover:text-amber-400'
                              }`}
                              title="Báo cáo nội dung chưa chính xác"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {isGenerating && !activeSession.messages.some(m => m.isStreaming && m.content.trim().length > 0) && (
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
                title={
                  isRecording
                    ? 'Dừng ghi âm'
                    : `Ghi âm giọng nói (${speechLang === 'en-US' ? 'Tiếng Anh' : 'Tiếng Việt'}) để hỏi AI`
                }
              >
                {isRecording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {isRecording && <span className="text-xs font-mono">{recordSeconds}s</span>}
              </button>

              <button
                type="button"
                onClick={() => setSpeechLang(prev => (prev === 'vi-VN' ? 'en-US' : 'vi-VN'))}
                disabled={isRecording}
                className="px-2 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-50 text-slate-300 hover:text-cyan-300 border border-white/10 transition shrink-0 flex items-center gap-1 text-[11px] font-bold"
                title="Chuyển ngôn ngữ nhận diện giọng nói (Tiếng Việt / Tiếng Anh)"
              >
                <Languages className="w-3.5 h-3.5" />
                <span>{speechLang === 'en-US' ? 'EN' : 'VI'}</span>
              </button>

              <textarea
                rows={1}
                value={inputPrompt}
                disabled={!canUseAi}
                onChange={e => setInputPrompt(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSend();
                  }
                }}
                placeholder={
                  canUseAi
                    ? 'Hỏi Astrapeidia AI bất kỳ bài tập THPT nào, hoặc đính kèm ảnh / ghi âm giọng nói...'
                    : 'Quyền sử dụng Trợ lý AI (ai.self) hiện đang bị Quản trị viên tạm tắt.'
                }
                className="flex-1 resize-none px-3.5 py-2.5 rounded-lg bg-[#0d132b] border border-white/15 text-sm text-white placeholder-slate-400 focus:outline-none focus:border-cyan-400 max-h-28 disabled:opacity-50"
              />

              {isGenerating ? (
                <button
                  type="button"
                  onClick={handleStopStreaming}
                  className="px-4 py-2.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold flex items-center gap-1.5 transition shrink-0"
                  title="Dừng luồng trả lời hiện tại"
                >
                  <Square className="w-4 h-4" />
                  <span className="hidden sm:inline">Dừng</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={!canUseAi || (!inputPrompt.trim() && !attachedImage && !attachedAudio)}
                  className="px-4 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-sm font-semibold flex items-center gap-1.5 transition shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Gửi</span>
                </button>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
