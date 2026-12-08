import React, { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { AlertCircle, Bot, Send, Sparkles, User } from 'lucide-react';
import Card from '../components/Card';
import Button from '../components/Button';
import StatusIndicator from '../components/StatusIndicator';
import { SUGGESTED_CHAT_PROMPTS } from '../utils';

export default function AiDetectivePage() {
  const { aiStatus } = useOutletContext();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'sys-init',
      role: 'system',
      text: 'Findora Detective UI is ready. Live Gemini assistant responses require Phase 3 chatbot backend integration (`POST /api/chatbot/ask`) and a configured GEMINI_API_KEY.',
    },
  ]);

  const sendPrompt = (promptText) => {
    const trimmed = promptText.trim();
    if (!trimmed) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    // Never fabricate fake Gemini responses in Phase 2.
    const pendingNotice = {
      id: `pending-${Date.now() + 1}`,
      role: 'error',
      text: 'Chatbot backend endpoint (`POST /api/chatbot/ask`) is pending Phase 3 implementation. No simulated AI response was generated.',
    };

    setMessages((prev) => [...prev, userMsg, pendingNotice]);
    setInput('');
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card
        title="Findora Detective"
        subtitle="Conversational lost & found assistant powered by Google Gemini (Phase 3)"
        action={
          <StatusIndicator
            status={aiStatus?.operational ? 'connected' : 'pending'}
            label={aiStatus?.operational ? 'Gemini Ready' : 'Chatbot Backend Pending'}
          />
        }
      >
        {/* Suggested Prompts */}
        <div className="mb-4">
          <p className="mb-2 text-xs font-semibold text-[#64748B]">
            Suggested Prompts
          </p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_CHAT_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => sendPrompt(prompt)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-[#6D28D9] hover:bg-violet-50 hover:text-[#6D28D9]"
              >
                <Sparkles className="h-3 w-3 text-[#6D28D9]" />
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* Message History */}
        <div className="h-96 space-y-3 overflow-y-auto rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isError = msg.role === 'error';
            return (
              <div
                key={msg.id}
                className={`flex items-start gap-3 ${
                  isUser ? 'flex-row-reverse' : ''
                }`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    isUser
                      ? 'bg-[#6D28D9] text-white'
                      : isError
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-indigo-100 text-[#4F46E5]'
                  }`}
                >
                  {isUser ? (
                    <User className="h-4 w-4" />
                  ) : isError ? (
                    <AlertCircle className="h-4 w-4" />
                  ) : (
                    <Bot className="h-4 w-4" />
                  )}
                </div>

                <div
                  className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                    isUser
                      ? 'bg-[#6D28D9] text-white'
                      : isError
                        ? 'border border-amber-200 bg-amber-50 text-amber-900'
                        : 'border border-[#E2E8F0] bg-white text-[#0F172A]'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(input);
          }}
          className="mt-4 flex gap-2.5"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Findora Detective about reporting, matching, or claim status..."
            className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/20"
          />
          <Button type="submit" variant="primary" icon={Send}>
            Send
          </Button>
        </form>
      </Card>
    </div>
  );
}
