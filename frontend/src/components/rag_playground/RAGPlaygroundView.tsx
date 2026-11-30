import React, { useState, useRef, useEffect } from 'react';
import {
  Sparkles,
  Send,
  SlidersHorizontal,
  Bot,
  User,
  Trash2,
  Copy,
  Check,
  ShieldCheck,
  Search
} from 'lucide-react';
import { DocumentMetadata, QueryResponse, ChatMessage } from '../../types';
import { apiClient } from '../../api/client';

interface RAGPlaygroundViewProps {
  documents: DocumentMetadata[];
}

export const RAGPlaygroundView: React.FC<RAGPlaygroundViewProps> = ({ documents }) => {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: 'Hello! I am your AI Project Intelligence Assistant. Ask me anything about your project scope, milestones, delivery risks, active blockers, or team assignments. My answers are strictly grounded in your uploaded project documents with zero hallucinations.',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
  ]);
  const [question, setQuestion] = useState('');
  const [topK, setTopK] = useState(4);
  const [similarityThreshold, setSimilarityThreshold] = useState(0.20);
  const [selectedDocId, setSelectedDocId] = useState<string>('all');
  const [isQuerying, setIsQuerying] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isQuerying]);

  const sampleQuestions = [
    'What are the core deliverables and milestones of the project?',
    'What potential risks, schedule concerns, or delivery blockers are identified?',
    'What action items and pending tasks are assigned to team members?',
    'What is the defined project scope, and what is excluded?'
  ];

  const handleQuery = async (e?: React.FormEvent, customQ?: string) => {
    if (e) e.preventDefault();
    const queryText = (customQ || question).trim();
    if (!queryText || isQuerying) return;

    const userMsgId = `user-${Date.now()}`;
    const userMsg: ChatMessage = {
      id: userMsgId,
      role: 'user',
      content: queryText,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuestion('');
    setIsQuerying(true);

    try {
      const docIds = selectedDocId === 'all' ? undefined : [selectedDocId];
      const res: QueryResponse = await apiClient.queryRAG({
        question: queryText,
        top_k: topK,
        document_ids: docIds,
        similarity_threshold: similarityThreshold,
      });

      const assistantMsg: ChatMessage = {
        id: `asst-${Date.now()}`,
        role: 'assistant',
        content: res.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sources: res.source_documents,
        confidence: res.confidence_assessment,
        latency_ms: res.latency_ms
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        role: 'assistant',
        content: `Error executing query: ${err.message}. Please verify the backend is active.`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsQuerying(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const clearChat = () => {
    setMessages([
      {
        id: 'welcome-reset',
        role: 'assistant',
        content: 'Chat history cleared. What would you like to explore in your project documents?',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }
    ]);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-8 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">RAG Playground</h2>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              Module 8 • Grounded RAG
            </span>
          </div>
          <p className="text-sm text-slate-500 font-normal mt-1">
            Query your project knowledge base in natural language. Answers are strictly synthesized from your uploaded documents.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowConfig(!showConfig)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition shadow-2xs cursor-pointer ${
              showConfig ? 'bg-indigo-50 border-indigo-300 text-indigo-700' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4 text-indigo-600" />
            <span>RAG Hyperparameters</span>
          </button>

          <button
            onClick={clearChat}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 transition shadow-2xs cursor-pointer"
            title="Clear Chat History"
          >
            <Trash2 className="w-4 h-4 text-slate-500" />
          </button>
        </div>
      </div>

      {/* RAG Hyperparameters Drawer */}
      {showConfig && (
        <div className="bg-white p-5 rounded-2xl border border-indigo-100 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-5 text-sm">
          <div>
            <label className="font-bold text-slate-700 text-xs block mb-1">Target Document Scope</label>
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full p-2.5 rounded-xl border border-slate-200 text-sm font-medium bg-slate-50/50 focus:outline-indigo-500"
            >
              <option value="all">Entire Project (All Documents)</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.filename}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="font-bold text-slate-700 text-xs">Top-K Context Chunks</label>
              <span className="font-mono font-bold text-xs text-indigo-600">{topK} chunks</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              className="w-full accent-indigo-600 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="font-bold text-slate-700 text-xs">Similarity Threshold</label>
              <span className="font-mono font-bold text-xs text-indigo-600">{(similarityThreshold * 100).toFixed(0)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={0.8}
              step={0.05}
              value={similarityThreshold}
              onChange={(e) => setSimilarityThreshold(Number(e.target.value))}
              className="w-full accent-indigo-600 cursor-pointer"
            />
          </div>
        </div>
      )}

      {/* Chat Messages Container */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col h-[520px] sm:h-[580px] max-h-[78vh] overflow-hidden">
        {/* Messages Feed */}
        <div className="flex-1 p-3.5 sm:p-6 overflow-y-auto overflow-x-hidden space-y-4 sm:space-y-5">
          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex gap-2.5 sm:gap-3.5 ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-slate-900 flex items-center justify-center text-white shrink-0 shadow-xs">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`max-w-[88%] sm:max-w-2xl rounded-2xl p-3.5 sm:p-4.5 text-sm space-y-2.5 break-words [overflow-wrap:anywhere] min-w-0 overflow-hidden ${
                    isUser
                      ? 'bg-slate-900 text-white rounded-tr-xs shadow-xs'
                      : 'bg-slate-50/80 border border-slate-200/90 text-slate-800 rounded-tl-xs shadow-2xs'
                  }`}
                >
                  <p className="leading-relaxed whitespace-pre-wrap font-normal break-words [overflow-wrap:anywhere]">{msg.content}</p>

                  {/* Assistant Metadata (Sources & Citations) */}
                  {!isUser && msg.sources && msg.sources.length > 0 && (
                    <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between flex-wrap gap-2 text-xs">
                      <div className="flex items-center gap-1.5 text-slate-500 font-medium flex-wrap max-w-full">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="shrink-0">Sources:</span>
                        <div className="flex gap-1 flex-wrap max-w-full">
                          {msg.sources.map((s, idx) => (
                            <span key={idx} className="bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-700 font-mono text-xs max-w-[200px] truncate" title={s}>
                              {s}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-slate-400 shrink-0">
                        {msg.latency_ms && <span>{msg.latency_ms}ms</span>}
                        <button
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="hover:text-slate-700 cursor-pointer p-1"
                          title="Copy message"
                        >
                          {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className={`text-xs font-medium ${isUser ? 'text-slate-400 text-right' : 'text-slate-400'}`}>
                    {msg.timestamp}
                  </div>
                </div>

                {isUser && (
                  <div className="w-8 h-8 rounded-xl bg-slate-200 flex items-center justify-center text-slate-700 shrink-0 font-bold text-xs">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}

          {/* Thinking state */}
          {isQuerying && (
            <div className="flex gap-3.5 items-center text-slate-500 text-sm font-medium animate-pulse">
              <div className="w-8 h-8 rounded-xl bg-indigo-600 flex items-center justify-center text-white shrink-0">
                <Sparkles className="w-4 h-4 animate-spin" />
              </div>
              <span className="text-xs sm:text-sm">Searching vector store & synthesizing answer...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Prompt Suggestions */}
        <div className="px-3.5 sm:px-5 py-2 sm:py-2.5 bg-slate-50/70 border-t border-slate-200/80 flex items-center gap-2 overflow-x-auto text-xs scrollbar-none">
          <span className="font-bold text-slate-500 uppercase tracking-wider shrink-0 flex items-center gap-1">
            <Search className="w-3 h-3" /> Quick Inquiries:
          </span>
          {sampleQuestions.map((q, idx) => (
            <button
              key={idx}
              onClick={() => handleQuery(undefined, q)}
              disabled={isQuerying}
              className="bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 px-2.5 sm:px-3 py-1 rounded-lg shrink-0 transition font-medium cursor-pointer text-xs whitespace-nowrap"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Query Input Bar */}
        <form onSubmit={handleQuery} className="p-2.5 sm:p-4 bg-white border-t border-slate-200 flex items-center gap-2 sm:gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={isQuerying}
            placeholder={
              documents.length === 0
                ? "Upload project documents first..."
                : "Ask about deadlines, scope, risks, blockers, or assigned tasks..."
            }
            className="flex-1 p-2.5 sm:p-3 rounded-xl border border-slate-200 bg-slate-50/50 text-xs sm:text-sm focus:outline-indigo-500 focus:bg-white transition"
          />

          <button
            type="submit"
            disabled={!question.trim() || isQuerying}
            className="px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 sm:gap-2 transition shadow-sm cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
};
