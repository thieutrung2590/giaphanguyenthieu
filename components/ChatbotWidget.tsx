'use client';

import React, { useState, useRef, useEffect, Fragment } from 'react';

type ParsedPart = {
  id: string;
  type: 'text' | 'link';
  content: string;
  url?: string;
};

type ParsedLine = {
  id: string;
  parts: ParsedPart[];
};

type ChatMessage = {
  id: string;
  role: 'user' | 'bot';
  text: string;
  parsedLines: ParsedLine[];
};

export default function ChatbotWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Hàm tạo tin nhắn và phân tích link Markdown ngay từ đầu để tránh dùng index làm key khi render
  const createMessage = (role: 'user' | 'bot', text: string): ChatMessage => {
    const parsedLines = text.split('\n').map((line) => {
      const parts: ParsedPart[] = [];
      const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
      let lastIndex = 0;
      let match;

      while ((match = linkRegex.exec(line)) !== null) {
        if (match.index > lastIndex) {
          parts.push({
            id: crypto.randomUUID(),
            type: 'text',
            content: line.substring(lastIndex, match.index),
          });
        }
        parts.push({
          id: crypto.randomUUID(),
          type: 'link',
          content: match[1],
          url: match[2],
        });
        lastIndex = linkRegex.lastIndex;
      }

      if (lastIndex < line.length) {
        parts.push({
          id: crypto.randomUUID(),
          type: 'text',
          content: line.substring(lastIndex),
        });
      }

      return {
        id: crypto.randomUUID(),
        parts,
      };
    });

    return {
      id: crypto.randomUUID(),
      role,
      text,
      parsedLines,
    };
  };

  useEffect(() => {
    const savedChat = localStorage.getItem('giapha_chat_history');
    if (savedChat) {
      try {
        const parsed = JSON.parse(savedChat);
        // Đảm bảo tương thích với lịch sử cũ chưa có cấu trúc id và parsedLines
        const validHistory = parsed.map((msg: Partial<ChatMessage> & { role: 'user' | 'bot'; text: string }) =>
          msg.parsedLines && msg.id ? (msg as ChatMessage) : createMessage(msg.role, msg.text)
        );
        queueMicrotask(() => {
          setChatHistory(validHistory);
        });
      } catch (error: unknown) {
        console.error('Lỗi khi đọc lịch sử chat:', error);
      }
    }
  }, []);

  useEffect(() => {
    if (chatHistory.length > 0) {
      localStorage.setItem('giapha_chat_history', JSON.stringify(chatHistory));
    } else {
      localStorage.removeItem('giapha_chat_history');
    }
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, isLoading]);

  const sendMessage = async () => {
    // Không cho gửi khi đang loading hoặc tin nhắn rỗng
    if (isLoading || !message.trim()) return;

    const userMsg = message;
    setMessage('');
    
    setChatHistory((prev) => [...prev, createMessage('user', userMsg)]);
    setIsLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMsg }),
      });

      const contentType = res.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        throw new Error('Bị chặn truy cập. Có thể do Middleware yêu cầu đăng nhập.');
      }

      const data = await res.json();

      if (!res.ok) {
        // Kiểm tra tồn tại của data và data.reply
        throw new Error((data && data.reply) ? data.reply : 'Máy chủ trả về lỗi không xác định.');
      }

      // Kiểm tra tính hợp lệ của dữ liệu phản hồi
      if (!data || !data.reply || typeof data.reply !== 'string') {
        throw new Error('Dữ liệu phản hồi từ máy chủ không hợp lệ.');
      }

      setChatHistory((prev) => [...prev, createMessage('bot', data.reply)]);
    } catch (error: unknown) {
      // Bắt lỗi không dùng any, xử lý type an toàn
      let errorMessage = 'Lỗi không xác định';
      if (error instanceof Error) {
        errorMessage = error.message;
      } else if (typeof error === 'string') {
        errorMessage = error;
      }

      setChatHistory((prev) => [
        ...prev,
        createMessage('bot', `Chi tiết lỗi: ${errorMessage}`),
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const clearHistory = () => {
    if (window.confirm('Bạn có chắc chắn muốn xóa toàn bộ lịch sử trò chuyện?')) {
      setChatHistory([]);
      localStorage.removeItem('giapha_chat_history');
    }
  };

  return (
    <div className="fixed bottom-20 sm:bottom-22 right-4 sm:right-6 z-40 font-sans">
      {isOpen ? (
        <div className="bg-[#fcfaf8] rounded-xl shadow-2xl w-[calc(100vw-2rem)] sm:w-[360px] h-[min(500px,calc(100vh-140px))] flex flex-col border border-amber-200 overflow-hidden">
          <div className="bg-amber-700 text-white p-4 flex justify-between items-center shadow-sm">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse"></div>
              <h3 className="font-semibold text-sm tracking-wide">Trợ lý Gia Phả</h3>
            </div>
            <div className="flex items-center gap-3">
              {chatHistory.length > 0 && (
                <button
                  onClick={clearHistory}
                  className="text-amber-200 hover:text-white transition-colors text-xs font-medium"
                  title="Xóa lịch sử"
                >
                  Xóa
                </button>
              )}
              <button
                onClick={() => setIsOpen(false)}
                className="text-amber-200 hover:text-white transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          <div className="flex-1 p-4 overflow-y-auto custom-scrollbar bg-[#faf8f5] flex flex-col gap-3">
            {chatHistory.length === 0 && (
              <div className="text-center text-amber-700/70 text-xs mt-4">
                Xin chào! Tôi có thể giúp bạn tìm kiếm thông tin về các thành viên trong gia phả.
              </div>
            )}

            {chatHistory.map((chat) => (
              <div
                key={chat.id}
                className={`max-w-[85%] rounded-2xl p-3 text-sm leading-relaxed ${
                  chat.role === 'user'
                    ? 'bg-amber-600 text-white self-end rounded-tr-sm shadow-md'
                    : 'bg-white text-stone-800 self-start border border-amber-100 shadow-sm rounded-tl-sm'
                }`}
              >
                {chat.parsedLines.map((line) => (
                  <span key={line.id} className="block mb-1">
                    {line.parts.map((part) => {
                      if (part.type === 'link') {
                        return (
                          <a
                            key={part.id}
                            href={part.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={
                              chat.role === 'user'
                                ? 'underline font-semibold text-white'
                                : 'underline font-bold text-blue-600 hover:text-blue-800'
                            }
                          >
                            {part.content}
                          </a>
                        );
                      }
                      return <Fragment key={part.id}>{part.content}</Fragment>;
                    })}
                  </span>
                ))}
              </div>
            ))}

            {isLoading && (
              <div className="bg-white text-stone-800 self-start max-w-[85%] rounded-2xl rounded-tl-sm p-3 border border-amber-100 shadow-sm flex gap-1 items-center">
                <div className="w-2 h-2 bg-amber-500 rounded-full animate-bounce"></div>
                <div className="w-2 h-2 bg-amber-500 rounded-full animate-bounce delay-100"></div>
                <div className="w-2 h-2 bg-amber-500 rounded-full animate-bounce delay-200"></div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="p-3 bg-white border-t border-amber-100 flex gap-2">
            <input
              type="text"
              className="flex-1 bg-amber-50/50 text-stone-800 rounded-full px-4 py-2 text-sm border border-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-600/50 transition-all placeholder-amber-700/40"
              placeholder="Hỏi về thành viên..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !isLoading && message.trim() && sendMessage()}
              disabled={isLoading}
            />
            <button
              onClick={sendMessage}
              disabled={isLoading || !message.trim()}
              className="bg-amber-600 text-white rounded-full w-10 h-10 flex items-center justify-center hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-md"
            >
              <svg className="w-4 h-4 ml-1" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
              </svg>
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setIsOpen(true)}
          aria-label="Mở Trợ lý Gia Phả"
          className="bg-amber-700 text-white rounded-full size-12 sm:size-13 flex items-center justify-center shadow-xl hover:bg-amber-800 transition-transform transform hover:-translate-y-1 border-2 border-white/20"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
          </svg>
        </button>
      )}
    </div>
  );
}
