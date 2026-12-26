import React, { useState, useRef, useEffect } from 'react';
import { Send, Loader2, AlertCircle } from 'lucide-react';
import { AnalyticsSnapshotResponse, DashboardFilters } from '../../../shared/types';
import { SectionTitle } from '../UiPrimitives';

interface Message {
  role: 'user' | 'assistant';
  text: string;
}

const SUGGESTED_QUESTIONS = [
  'Are night orders profitable?',
  'Which city is losing the most money?',
  'Which hour has the highest contribution margin?',
  'What is the night repeat rate?',
  'Does free delivery increase night orders?',
  'What are the major data-quality issues?',
  'What should the CFO do about night delivery?',
  'Compare night and day profitability.',
];

export function AskAiView({
  snapshot,
  filters,
}: {
  snapshot: AnalyticsSnapshotResponse;
  filters: DashboardFilters;
}) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const sendQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setError(null);
    const nextHistory: Message[] = [...messages, { role: 'user', text: trimmed }];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          history: messages,
          filters,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Failed to get response from Ask Ziptto AI.');
      }
      setMessages([...nextHistory, { role: 'assistant', text: data.answer }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach AI assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  return (
    <div className="space-y-5">
      <SectionTitle
        title="Ask Ziptto AI"
        subtitle="Server-side Gemini analytics assistant strictly grounded on your uploaded dataset's calculated metrics — never invents numbers."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Suggested Prompts */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="text-xs font-semibold text-slate-700 mb-2">Suggested Executive Questions</div>
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              disabled={loading}
              onClick={() => void sendQuestion(q)}
              className="w-full text-left text-xs text-slate-700 hover:text-blue-700 bg-slate-50 hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 rounded-lg px-3 py-2.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {q}
            </button>
          ))}
          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            Dataset state:{' '}
            <span className="font-medium text-slate-700">
              {snapshot.status === 'ready'
                ? `${snapshot.datasetMeta.sourceLabel} (live grounded)`
                : 'No dataset uploaded yet'}
            </span>
          </div>
        </div>

        {/* Chat Container */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl flex flex-col h-[560px]">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Analytical Conversation</h3>
              <p className="text-[11px] text-slate-500">
                Answers show formulas, exact units, and data limitations when unavailable.
              </p>
            </div>
            {messages.length > 0 && (
              <button
                onClick={() => {
                  setMessages([]);
                  setError(null);
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-6">
                <div className="text-sm font-semibold text-slate-900">Ask a question about Ziptto&apos;s performance</div>
                <p className="mt-1.5 text-xs text-slate-500 max-w-md leading-relaxed">
                  Select a suggested prompt on the left or ask any natural-language question about
                  profitability, cities, hourly unit economics, data quality, or the free-delivery experiment.
                </p>
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-navy-900 text-white'
                        : 'bg-slate-50 border border-slate-200 text-slate-800'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>
              ))
            )}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-xs text-slate-600 inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                  Querying verified metrics...
                </div>
              </div>
            )}
            {error && (
              <div className="bg-rose-50 border border-rose-200 rounded-lg px-4 py-3 text-xs text-rose-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSubmit} className="p-3.5 border-t border-slate-200 flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about unit economics, city losses, repeat rate, or experiment lift..."
              className="flex-1 text-sm bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              Ask
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
