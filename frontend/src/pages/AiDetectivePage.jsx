import React, { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { AlertCircle, Bot, Send, Sparkles, User } from 'lucide-react';
import Card from '../components/Card';
import Button from '../components/Button';
import StatusIndicator from '../components/StatusIndicator';
import { SUGGESTED_CHAT_PROMPTS } from '../utils';
import { chatbotService } from '../services/chatbotService';
import { extractApiError } from '../services/api';

export default function AiDetectivePage() {
  const { aiStatus } = useOutletContext();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'sys-init',
      role: 'assistant',
      text: 'Hello! I am Findora Detective. Ask me about your reported items, investigation status, potential matches, or how Findora AI works.',
      meta: 'Grounded in your authorized SQLite records',
    },
  ]);

  const sendPrompt = async (promptText) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const historyPayload = messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const res = await chatbotService.sendMessage(trimmed, historyPayload);
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          meta: `${res.model} • ${res.duration_ms} ms • Grounded in ${res.grounded_reports} report(s), ${res.grounded_matches} match(es)`,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'error',
          text: extractApiError(err, 'AI Detective failed to reach Gemini.'),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card
        title="Findora Detective"
        subtitle="Real Google Gemini assistant grounded strictly in your authorized SQLite records"
        action={
          <StatusIndicator
            status={aiStatus?.operational ? 'connected' : 'pending'}
            label={aiStatus?.operational ? 'Gemini Operational' : 'Gemini Unavailable'}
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
                disabled={sending}
                onClick={() => sendPrompt(prompt)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-medium text-[#0F172A] transition hover:border-[#6D28D9] hover:bg-violet-50 hover:text-[#6D28D9] disabled:opacity-60"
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
                        ? 'bg-red-100 text-[#EF4444]'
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
                        ? 'border border-red-200 bg-red-50 text-[#EF4444]'
                        : 'border border-[#E2E8F0] bg-white text-[#0F172A]'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                  {msg.meta && (
                    <p className="mt-1.5 text-[10px] text-[#64748B]">{msg.meta}</p>
                  )}
                </div>
              </div>
            );
          })}

          {sending && (
            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <Bot className="h-4 w-4 animate-pulse text-[#4F46E5]" />
              <span>Consulting Gemini &amp; authorized report records...</span>
            </div>
          )}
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
            disabled={sending}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Findora Detective about your reports, matches, or investigation status..."
            className="flex-1 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#6D28D9] focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/20"
          />
          <Button type="submit" variant="primary" icon={Send} loading={sending}>
            Send
          </Button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[#E2E8F0] pt-3 text-xs">
          <span className="text-[#64748B]">Quick Jump:</span>
          <Link to="/app/matches" className="font-semibold text-[#6D28D9] hover:underline">AI Matches</Link>
          <Link to="/app/claims" className="font-semibold text-[#6D28D9] hover:underline">Ownership Claims</Link>
          <Link to="/app/recovery" className="font-semibold text-[#6D28D9] hover:underline">Recovery &amp; QR</Link>
          <Link to="/app/map" className="font-semibold text-[#6D28D9] hover:underline">Location Map</Link>
        </div>
      </Card>
    </div>
  );
}
