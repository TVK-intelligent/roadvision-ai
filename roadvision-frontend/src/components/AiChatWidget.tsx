import React, { useState, useRef, useEffect } from 'react';
import { incidentApi } from '../services/incidentApi';
import { useAuth } from '../context/AuthContext';
import { User } from '../types';
import {
  Bot,
  X,
  Send,
  Sparkles,
  Loader2,
  ChevronDown,
  RotateCcw,
  Eye,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  FileText,
  ExternalLink,
} from 'lucide-react';
import { Link } from 'react-router-dom';

interface ChatWidget {
  type: string;
  title: string;
  actionUrl?: string;
  actionLabel?: string;
  stats?: Array<{
    label: string;
    value: string;
    color?: string;
    subtext?: string;
  }>;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  referencedIncidents?: Array<{
    id: number;
    trackingCode: string;
    title: string;
    status: string;
    address: string;
    category: string;
  }>;
  widget?: ChatWidget;
}

const getInitialWelcomeMessage = (user: User | null): string => {
  if (!user) {
    return 'Xin chào bạn! Mình là **Trợ lý RoadVision**.\n\nMình có thể giúp bạn nhanh các việc sau:\n- 🔍 **Tra cứu tiến độ sửa chữa** (ví dụ: gõ `#83` hoặc `#RC-9392`)\n- 📋 **Xem phản ánh bạn đã gửi** & trạng thái xử lý\n- 🏆 **Kiểm tra điểm uy tín** và cách tích điểm\n- 📸 **Hướng dẫn 4 bước chụp ảnh rõ nét** để dễ nhận diện';
  }
  if (user.role === 'ROLE_ADMIN') {
    return `Xin chào **${user.fullName}**! Mình là **Trợ lý RoadVision**.\n\nMình có thể hỗ trợ bạn nắm nhanh tình hình:\n- 🗺️ **Theo khu vực:** Tỉnh nào đang có nhiều sự cố chưa xử lý nhất?\n- ⏱️ **Cảnh báo trễ hạn:** Những sự cố nào sắp hoặc đã quá thời gian xử lý?\n- ⚖️ **Gợi ý phân công:** Cân đối công việc giữa các đội\n- 🤖 **Thống kê nhận diện:** Loại hư hỏng nào được ghi nhận nhiều nhất?\n- 🔄 **Theo dõi phản hồi:** Số lượng sự cố cần làm lại\n\nHôm nay bạn muốn xem thông tin nào?`;
  }
  if (user.role === 'ROLE_STAFF') {
    return `Xin chào **${user.fullName}**! Mình là **Trợ lý RoadVision**.\n\nMình có thể hỗ trợ nhanh cho ca làm việc của đội bạn:\n- 👷 **Xem nhiệm vụ:** Hôm nay đội của tôi có bao nhiêu việc?\n- 🎯 **Việc ưu tiên:** Điểm nào cần xử lý trước?\n- 📋 **Hướng dẫn khảo sát** các bước đo đạc ổ gà ngoài hiện trường\n- 📸 **Hướng dẫn chụp ảnh hoàn thành** (Trước - Trong - Sau khi sửa)\n- ⚠️ **Xem lý do làm lại:** Chi tiết các điểm cần sửa bổ sung\n\nHôm nay bạn cần mình hỗ trợ thông tin gì?`;
  }
  return `Xin chào **${user.fullName}**! Mình là **Trợ lý RoadVision**.\n\nMình có thể hỗ trợ bạn nhanh:\n- 📋 **Xem lại phản ánh đã gửi** & tiến độ sửa chữa\n- 🔍 **Tra cứu nhanh sự cố:** Gõ mã như **#RC-9392** hoặc **#83**\n- 🏆 **Xem điểm uy tín** và cách tích điểm\n- 📸 **Hướng dẫn 4 bước chụp ảnh rõ nét** để dễ nhận diện\n- 🛡️ **Gửi góp ý hoặc báo sửa lại** nếu mặt đường sau sửa chưa ổn\n\nHôm nay bạn cần mình giúp gì nào?`;
};

const getInitialSuggestions = (user: User | null): string[] => {
  if (!user || user.role === 'ROLE_CITIZEN') {
    return [
      'Tôi đang có bao nhiêu phản ánh?',
      'Trạng thái Đã phân tích ảnh nghĩa là gì?',
      'Điểm uy tín của tôi hiện tại',
      'Làm thế nào để gửi phản ánh về ổ gà?',
    ];
  }
  if (user.role === 'ROLE_STAFF') {
    return [
      'Hôm nay đội của tôi có bao nhiêu việc?',
      'Việc nào cần xử lý trước?',
      'Ảnh sau khi sửa cần chụp như thế nào?',
      'Các bước khảo sát một ổ gà gồm những gì?',
    ];
  }
  // ROLE_ADMIN
  return [
    'Tỉnh nào đang có nhiều sự cố chưa xử lý nhất?',
    'Những sự cố nào sắp quá hạn xử lý?',
    'Có cần điều chuyển việc giữa các đội không?',
    'Loại hư hỏng nào đang xuất hiện nhiều nhất?',
  ];
};

export const AiChatWidget: React.FC = () => {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      sender: 'assistant',
      text: getInitialWelcomeMessage(user),
      timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [suggestions, setSuggestions] = useState<string[]>(() => getInitialSuggestions(user));

  // Cập nhật tin nhắn chào & gợi ý khi người dùng chuyển đổi vai trò
  useEffect(() => {
    setMessages((prev) => {
      if (prev.length <= 1) {
        return [
          {
            id: 'welcome',
            sender: 'assistant',
            text: getInitialWelcomeMessage(user),
            timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
          },
        ];
      }
      return prev;
    });
    setSuggestions(getInitialSuggestions(user));
  }, [user?.id, user?.role]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen, messages]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || input).trim();
    if (!text || isLoading) return;

    const userMsgId = 'user-' + Date.now();
    const newMessages: ChatMessage[] = [
      ...messages,
      {
        id: userMsgId,
        sender: 'user',
        text,
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      },
    ];

    setMessages(newMessages);
    setInput('');
    setIsLoading(true);

    try {
      // Chuẩn bị lịch sử hội thoại
      const history = newMessages
        .filter((m) => m.id !== 'welcome')
        .slice(-6)
        .map((m) => ({
          role: m.sender === 'user' ? 'user' : 'model',
          content: m.text,
        }));

      const res = await incidentApi.chatWithAi({
        message: text,
        history,
      });

      const data = res.data;
      setMessages((prev) => [
        ...prev,
        {
          id: 'bot-' + Date.now(),
          sender: 'assistant',
          text: data.reply,
          timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
          referencedIncidents: data.referencedIncidents,
          widget: data.widget,
        },
      ]);

      if (data.suggestions && data.suggestions.length > 0) {
        setSuggestions(data.suggestions);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: 'bot-err-' + Date.now(),
          sender: 'assistant',
          text: 'Xin lỗi bạn, hệ thống đang bận một chút. Bạn vui lòng thử lại sau giây lát nhé!',
          timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleResetChat = () => {
    setMessages([
      {
        id: 'welcome',
        sender: 'assistant',
        text: getInitialWelcomeMessage(user),
        timestamp: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
    setSuggestions(getInitialSuggestions(user));
  };

  // Helper render text với định dạng Markdown chuyên nghiệp
  const renderInlineFormatted = (rawText: string) => {
    // Tách bold **bold**
    const boldParts = rawText.split(/(\*\*.*?\*\*)/g);
    return boldParts.map((bPart, bIdx) => {
      if (bPart.startsWith('**') && bPart.endsWith('**')) {
        return (
          <strong key={bIdx} className="font-bold text-slate-900">
            {bPart.slice(2, -2)}
          </strong>
        );
      }

      // Tách italic *italic*
      const italicParts = bPart.split(/(\*.*?\*)/g);
      return italicParts.map((iPart, iIdx) => {
        if (iPart.startsWith('*') && iPart.endsWith('*')) {
          return (
            <em key={iIdx} className="italic text-slate-700">
              {iPart.slice(1, -1)}
            </em>
          );
        }

        // Tách code `code`
        const codeParts = iPart.split(/(`.*?`)/g);
        return codeParts.map((cPart, cIdx) => {
          if (cPart.startsWith('`') && cPart.endsWith('`')) {
            return (
              <code key={cIdx} className="px-1 py-0.5 rounded bg-blue-50 text-blue-800 font-mono text-[11px] border border-blue-200">
                {cPart.slice(1, -1)}
              </code>
            );
          }
          return cPart;
        });
      });
    });
  };

  // Render toàn bộ nội dung tin nhắn Markdown
  const formatAiMessage = (content: string) => {
    const lines = content.split('\n');
    return (
      <div className="space-y-1.5 text-xs sm:text-[13px] leading-relaxed">
        {lines.map((line, idx) => {
          const trimmed = line.trim();

          // Header cấp 3 (###)
          if (trimmed.startsWith('### ')) {
            return (
              <h4 key={idx} className="font-bold text-slate-900 text-sm mt-2.5 mb-1 flex items-center gap-1.5 border-b border-slate-200 pb-1">
                {renderInlineFormatted(trimmed.replace('### ', ''))}
              </h4>
            );
          }

          // Header cấp 4 (####)
          if (trimmed.startsWith('#### ')) {
            return (
              <h5 key={idx} className="font-bold text-slate-800 text-xs mt-2 mb-0.5">
                {renderInlineFormatted(trimmed.replace('#### ', ''))}
              </h5>
            );
          }

          // Dòng gạch đầu dòng danh sách (- hoặc *)
          if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
            const itemContent = trimmed.replace(/^[-*]\s+/, '');
            return (
              <div key={idx} className="flex items-start gap-2 pl-1 py-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                <span className="text-slate-800 flex-1">{renderInlineFormatted(itemContent)}</span>
              </div>
            );
          }

          // Dòng đánh số (1. 2. 3.)
          if (/^\d+\.\s+/.test(trimmed)) {
            const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
            if (numMatch) {
              return (
                <div key={idx} className="flex items-start gap-2 pl-1 py-0.5">
                  <span className="font-bold text-blue-600 text-[11px] shrink-0 mt-0.5">{numMatch[1]}.</span>
                  <span className="text-slate-800 flex-1">{renderInlineFormatted(numMatch[2])}</span>
                </div>
              );
            }
          }

          // Dòng trống
          if (!trimmed) {
            return <div key={idx} className="h-1" />;
          }

          // Dòng thường
          return (
            <p key={idx} className="text-slate-800">
              {renderInlineFormatted(line)}
            </p>
          );
        })}
      </div>
    );
  };

  return (
    <div className="fixed bottom-6 right-6 z-50 flex flex-col items-end">
      {/* Cửa Sổ Chat Box */}
      {isOpen && (
        <div className="mb-4 w-[380px] sm:w-[430px] max-w-[calc(100vw-32px)] h-[580px] max-h-[calc(100vh-100px)] bg-white border border-slate-200/90 shadow-2xl rounded-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-6 duration-200">
          {/* Header */}
          <div className="px-4 py-3.5 bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 text-white flex items-center justify-between shadow-xs">
            <div className="flex items-center space-x-2.5">
              <div className="w-9 h-9 rounded-xl bg-white/15 text-white flex items-center justify-center ring-1 ring-white/25 shadow-sm">
                <Bot className="w-5 h-5 text-white" />
              </div>
              <div>
                <div className="flex items-center space-x-1.5">
                  <h3 className="text-sm font-bold text-white tracking-wide">Trợ lý RoadVision</h3>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse inline-block" title="Trực tuyến" />
                </div>
                <p className="text-[11px] text-blue-100/90 font-medium">Hỏi đáp & tra cứu sự cố 24/7</p>
              </div>
            </div>

            <div className="flex items-center space-x-1">
              <button
                type="button"
                onClick={handleResetChat}
                title="Làm mới hội thoại"
                className="p-1.5 text-blue-100 hover:text-white rounded-lg hover:bg-white/10 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Thu nhỏ"
                className="p-1.5 text-blue-100 hover:text-white rounded-lg hover:bg-white/10 transition cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Danh Sách Tin Nhắn */}
          <div className="flex-1 p-4 overflow-y-auto space-y-3.5 bg-slate-50/50">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 leading-relaxed shadow-xs ${
                    m.sender === 'user'
                      ? 'bg-blue-600 text-white rounded-br-xs'
                      : 'bg-white text-slate-800 border border-slate-200/90 rounded-bl-xs'
                  }`}
                >
                  {m.sender === 'user' ? (
                    <p className="text-xs sm:text-[13px]">{m.text}</p>
                  ) : (
                    formatAiMessage(m.text)
                  )}

                  {/* Generative UI Widget Card */}
                  {m.widget && (
                    <div className="mt-3 bg-gradient-to-br from-slate-50 to-slate-100/90 rounded-xl p-3 border border-slate-200 shadow-xs space-y-2.5">
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 pb-2">
                        <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5 truncate">
                          <Sparkles className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span>{m.widget.title}</span>
                        </span>
                        {m.widget.actionUrl && (
                          <Link
                            to={m.widget.actionUrl}
                            onClick={() => setIsOpen(false)}
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 shrink-0 transition-colors"
                          >
                            <span>{m.widget.actionLabel || 'Xem chi tiết'}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </div>

                      {m.widget.stats && m.widget.stats.length > 0 && (
                        <div className="grid grid-cols-2 gap-2">
                          {m.widget.stats.map((st, sIdx) => {
                            const colorClass =
                              st.color === 'rose'
                                ? 'bg-rose-50/90 border-rose-200 text-rose-800'
                                : st.color === 'amber'
                                ? 'bg-amber-50/90 border-amber-200 text-amber-800'
                                : st.color === 'emerald'
                                ? 'bg-emerald-50/90 border-emerald-200 text-emerald-800'
                                : 'bg-blue-50/90 border-blue-200 text-blue-800';

                            return (
                              <div
                                key={sIdx}
                                className={`p-2 rounded-lg border flex flex-col justify-between ${colorClass}`}
                              >
                                <span className="text-[10px] font-medium text-slate-500 uppercase tracking-wider truncate">
                                  {st.label}
                                </span>
                                <span className="text-xs sm:text-sm font-extrabold truncate mt-0.5">
                                  {st.value}
                                </span>
                                {st.subtext && (
                                  <span className="text-[10px] text-slate-500 truncate mt-0.5">
                                    {st.subtext}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Card sự cố được trích dẫn (RAG Incident Card) */}
                  {m.referencedIncidents && m.referencedIncidents.length > 0 && (
                    <div className="mt-3.5 space-y-2 border-t border-slate-100 pt-2.5">
                      <p className="text-[11px] font-bold text-blue-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                        <span>Sự cố liên quan:</span>
                      </p>
                      {m.referencedIncidents.map((inc) => (
                        <div
                          key={inc.id}
                          className="bg-slate-50/80 hover:bg-blue-50/50 rounded-xl p-2.5 border border-slate-200 text-[11px] flex flex-col gap-1.5 shadow-xs transition-colors"
                        >
                          <div className="flex items-center justify-between font-semibold">
                            <span className="text-blue-800 font-mono font-bold">
                              #{inc.id} {inc.trackingCode}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-100 text-blue-800 border border-blue-200">
                              {inc.status}
                            </span>
                          </div>
                          <div className="text-slate-800 font-medium line-clamp-1">{inc.title}</div>
                          {inc.address && (
                            <div className="flex items-center gap-1 text-slate-500 text-[10px]">
                              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                              <span className="truncate">{inc.address}</span>
                            </div>
                          )}
                          <Link
                            to={`/incidents/${inc.id}`}
                            onClick={() => setIsOpen(false)}
                            className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-semibold text-[11px] mt-1 pt-1 border-t border-slate-200/60"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Xem chi tiết sự cố</span>
                            <ExternalLink className="w-2.5 h-2.5 ml-0.5" />
                          </Link>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-[10px] text-slate-400 mt-1 px-1 font-mono">
                  {m.timestamp}
                </span>
              </div>
            ))}

            {isLoading && (
              <div className="flex items-center space-x-2 text-slate-500 bg-white w-fit px-3.5 py-2.5 rounded-2xl rounded-bl-none border border-slate-200 shadow-xs">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span className="text-xs font-medium">Đang tìm câu trả lời...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Gợi Ý Câu Hỏi Nhanh (Smart Suggestions) */}
          {suggestions.length > 0 && !isLoading && (
            <div className="px-3 py-2 border-t border-slate-200/80 bg-slate-50 flex gap-1.5 overflow-x-auto scrollbar-none">
              {suggestions.slice(0, 3).map((sug, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleSendMessage(sug)}
                  className="shrink-0 text-[11px] bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 px-3 py-1 rounded-full border border-slate-200 hover:border-blue-300 shadow-xs transition-colors cursor-pointer truncate max-w-[210px]"
                >
                  💡 {sug}
                </button>
              ))}
            </div>
          )}

          {/* Ô Nhập Tin Nhắn */}
          <div className="p-3 border-t border-slate-200 bg-white">
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Hỏi về sự cố, nhập mã #83, cách chụp ảnh..."
                disabled={isLoading}
                className="flex-1 bg-slate-50 border border-slate-200 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none transition disabled:opacity-50"
              />
              <button
                type="button"
                onClick={() => handleSendMessage()}
                disabled={!input.trim() || isLoading}
                className="p-2.5 rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-xs cursor-pointer shrink-0"
                title="Gửi tin nhắn"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Nút Tròn Kích Hoạt Chat (Floating Button) */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="group relative flex items-center justify-center w-14 h-14 rounded-full bg-gradient-to-tr from-blue-700 to-blue-500 text-white shadow-xl hover:shadow-blue-500/40 hover:scale-105 active:scale-95 transition-all duration-200 cursor-pointer"
        title="Trợ lý RoadVision"
      >
        <div className="absolute -top-1 -right-1 flex h-4 w-4">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500 border-2 border-white" />
        </div>

        {isOpen ? (
          <X className="w-6 h-6 transition-transform group-hover:rotate-90 duration-200" />
        ) : (
          <div className="relative">
            <Bot className="w-7 h-7" />
            <Sparkles className="w-3.5 h-3.5 text-amber-300 absolute -top-1 -right-1.5 animate-bounce" />
          </div>
        )}
      </button>
    </div>
  );
};
