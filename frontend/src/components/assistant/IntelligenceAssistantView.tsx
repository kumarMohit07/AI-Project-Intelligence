import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  SlidersHorizontal,
  Bot,
  User,
  Trash2,
  Copy,
  Check,
  ShieldCheck,
  Search,
  RefreshCw,
  FileText,
  ChevronDown,
  ChevronUp,
  AlertCircle
} from 'lucide-react';
import { DocumentMetadata, AssistantMessageRecord } from '../../types';
import { apiClient } from '../../api/client';

interface IntelligenceAssistantViewProps {
  projectId: string;
  documents: DocumentMetadata[];
}

export const IntelligenceAssistantView: React.FC<IntelligenceAssistantViewProps> = ({
  projectId,
  documents,
}) => {
  const [messages, setMessages] = useState<AssistantMessageRecord[]>([]);
  const [question, setQuestion] = useState('');
  const [topK, setTopK] = useState(6);
  const [similarityThreshold, setSimilarityThreshold] = useState(0.18);
  const [selectedDocId, setSelectedDocId] = useState<string>('all');
  const [isQuerying, setIsQuerying] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [expandedEvidence, setExpandedEvidence] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastUserQuestion, setLastUserQuestion] = useState<string>('');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadHistory();
  }, [projectId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isQuerying]);

  const loadHistory = async () => {
    try {
      const hist = await apiClient.getAssistantHistory(projectId);
      setMessages(hist);
      const lastUser = [...hist].reverse().find((m) => m.role === 'user');
      if (lastUser) setLastUserQuestion(lastUser.content);
    } catch {
      setMessages([]);
    }
  };

  const suggestedQuestions = [
    'Are we on track to complete the project?',
    'What are our biggest risks?',
    'Which tasks are overdue?',
    'What is our project health score?',
    'What are the current blockers?',
    'Summarize the latest meeting notes.',
    'What documentation is missing?',
  ];

  const handleSend = async (e?: React.FormEvent, customQuestion?: string, regenerate: boolean = false) => {
    if (e) e.preventDefault();
    const queryText = (customQuestion || question).trim();
    if (!queryText || isQuerying) return;

    setErrorMsg(null);
    setLastUserQuestion(queryText);
    if (!regenerate) {
      setQuestion('');
    }
    setIsQuerying(true);

    try {
      const docIds = selectedDocId === 'all' ? null : [selectedDocId];
      const resp = await apiClient.assistantChat({
        project_id: projectId,
        question: queryText,
        top_k: topK,
        similarity_threshold: similarityThreshold,
        document_ids: docIds,
        regenerate,
      });

      setMessages((prev) => {
        if (regenerate && prev.length > 0 && prev[prev.length - 1].role === 'assistant') {
          return [...prev.slice(0, -1), resp.assistant_message];
        }
        return [...prev, resp.user_message, resp.assistant_message];
      });
    } catch (err: any) {
      setErrorMsg(err.message || 'Assistant query failed. Check backend connectivity.');
    } finally {
      setIsQuerying(false);
    }
  };

  const handleClear = async () => {
    if (!confirm('Clear conversation history for this workspace?')) return;
    try {
      await apiClient.clearAssistantHistory(projectId);
      setMessages([]);
      setLastUserQuestion('');
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const renderMarkdownBlock = (text: string) => {
    return text.split('\n').map((line, i) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('### ')) {
        return (
          <h4 key={i} className="text-xs font-bold uppercase tracking-wider text-slate-900 pt-2 pb-1 border-b border-slate-200/70">
            {trimmed.replace('### ', '')}
          </h4>
        );
      }
      // Inline bold formatting (**...**)
      const parts = line.split(/(\*\*[^*]+\*\*)/g).map((seg, idx) => {
        if (seg.startsWith('**') && seg.endsWith('**')) {
          return <strong key={idx} className="font-bold text-slate-900">{seg.slice(2, -2)}</strong>;
        }
        return <span key={idx}>{seg}</span>;
      });
      return (
        <p key={i} className="leading-relaxed min-h-[0.75rem]">
          {parts}
        </p>
      );
    });
  };

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight">Project Intelligence Assistant</h2>
            <span className="text-xs font-mono font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
              Scope: {projectId}
            </span>
          </div>
          <p className="text-sm text-slate-500 mt-1">
            RAG-grounded conversational Q&A separating verified project facts from advisory recommendations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowConfig(!showConfig)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition ${showConfig ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Retrieval Settings</span>
          </button>

          {lastUserQuestion && (
            <button
              onClick={() => handleSend(undefined, lastUserQuestion, true)}
              disabled={isQuerying}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer disabled:opacity-40"
              title="Regenerate last assistant answer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isQuerying ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Regenerate</span>
            </button>
          )}

          <button
            onClick={handleClear}
            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-rose-600 cursor-pointer transition"
            title="Clear conversation"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Retrieval Drawer */}
      {showConfig && (
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="font-bold text-slate-700 block mb-1">Document Filter</label>
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full p-2 rounded-lg border border-slate-200 bg-slate-50"
            >
              <option value="all">All Workspace Documents ({documents.length})</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>{d.filename}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="flex justify-between font-bold text-slate-700 mb-1">
              <span>Top-K Chunks</span>
              <span className="font-mono">{topK}</span>
            </div>
            <input type="range" min={2} max={12} value={topK} onChange={(e) => setTopK(Number(e.target.value))} className="w-full accent-slate-900" />
          </div>
          <div>
            <div className="flex justify-between font-bold text-slate-700 mb-1">
              <span>Similarity Threshold</span>
              <span className="font-mono">{(similarityThreshold * 100).toFixed(0)}%</span>
            </div>
            <input type="range" min={0.1} max={0.7} step={0.05} value={similarityThreshold} onChange={(e) => setSimilarityThreshold(Number(e.target.value))} className="w-full accent-slate-900" />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          {lastUserQuestion && (
            <button onClick={() => handleSend(undefined, lastUserQuestion)} className="font-bold underline cursor-pointer">
              Retry
            </button>
          )}
        </div>
      )}

      {/* Main Chat Container */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs flex flex-col h-[560px] max-h-[75vh] overflow-hidden">
        <div className="flex-1 p-4 sm:p-6 overflow-y-auto space-y-5">
          {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-lg mx-auto space-y-3 py-8">
              <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <Bot className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Grounded Project Intelligence Ready</h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                Ask about schedule status, health score, overdue tasks, blockers, meeting summaries, or missing documentation. Every answer cites actual retrieved project artifacts.
              </p>
            </div>
          )}

          {messages.map((msg) => {
            const isUser = msg.role === 'user';
            const showEv = Boolean(expandedEvidence[msg.id]);
            return (
              <div key={msg.id} className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
                {!isUser && (
                  <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4" />
                  </div>
                )}

                <div
                  className={`max-w-[88%] sm:max-w-3xl rounded-xl p-4 text-xs sm:text-sm space-y-3 ${isUser
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50/90 border border-slate-200 text-slate-800'
                    }`}
                >
                  <div className="space-y-1 text-xs sm:text-[13px]">
                    {isUser ? <p className="whitespace-pre-wrap">{msg.content}</p> : renderMarkdownBlock(msg.content)}
                  </div>

                  {!isUser && (
                    <div className="pt-2 border-t border-slate-200/80 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${msg.has_relevant_context ? 'text-emerald-600' : 'text-amber-600'}`} />
                          <span className="text-slate-500 font-medium">{msg.confidence_assessment}</span>
                          {msg.source_documents.map((src, idx) => (
                            <span key={idx} className="bg-white px-2 py-0.5 rounded border border-slate-200 font-mono text-[11px] text-slate-700">
                              {src}
                            </span>
                          ))}
                        </div>

                        <div className="flex items-center gap-2 text-slate-400">
                          {msg.evidence_cards.length > 0 && (
                            <button
                              onClick={() => setExpandedEvidence((p) => ({ ...p, [msg.id]: !p[msg.id] }))}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              <span>{msg.evidence_cards.length} Evidence</span>
                              {showEv ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                            </button>
                          )}
                          <span>{msg.latency_ms}ms</span>
                          <button
                            onClick={() => handleCopy(msg.id, msg.content)}
                            className="p-1 hover:text-slate-800 cursor-pointer"
                            title="Copy answer"
                          >
                            {copiedId === msg.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      {showEv && msg.evidence_cards.length > 0 && (
                        <div className="grid grid-cols-1 gap-2 pt-2">
                          {msg.evidence_cards.map((ev) => (
                            <div key={ev.chunk_id} className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs space-y-1">
                              <div className="flex items-center justify-between text-[11px] text-slate-500">
                                <span className="font-semibold text-slate-800 flex items-center gap-1">
                                  <FileText className="w-3 h-3" />
                                  {ev.document_name} {ev.page_number ? `(Page ${ev.page_number})` : ''}
                                </span>
                                <span className="font-mono font-bold text-emerald-700">
                                  {(ev.similarity_score * 100).toFixed(0)}% match
                                </span>
                              </div>
                              <p className="text-slate-600 font-mono text-[11px] whitespace-pre-wrap leading-relaxed">{ev.excerpt}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}

          {isQuerying && (
            <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
              <div className="w-8 h-8 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                <RefreshCw className="w-4 h-4 animate-spin" />
              </div>
              <span>Retrieving document evidence and synthesizing grounded response...</span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Suggested Questions */}
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center gap-2 overflow-x-auto text-xs">
          <span className="font-bold text-slate-500 uppercase tracking-wider shrink-0 flex items-center gap-1">
            <Search className="w-3 h-3" /> Suggested:
          </span>
          {suggestedQuestions.map((qText, idx) => (
            <button
              key={idx}
              onClick={() => handleSend(undefined, qText)}
              disabled={isQuerying}
              className="bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg shrink-0 font-medium cursor-pointer whitespace-nowrap transition"
            >
              {qText}
            </button>
          ))}
        </div>

        {/* Input Form */}
        <form onSubmit={(e) => handleSend(e)} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2.5">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={isQuerying}
            placeholder={
              documents.length === 0
                ? 'Upload project documents to ask grounded questions...'
                : 'Ask about health score, overdue tasks, risks, blockers, or meeting notes...'
            }
            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:outline-hidden focus:ring-2 focus:ring-slate-900 focus:bg-white transition"
          />
          <button
            type="submit"
            disabled={!question.trim() || isQuerying}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition shadow-xs"
          >
            <Send className="w-4 h-4" />
            <span>Ask</span>
          </button>
        </form>
      </div>
    </div>
  );
};
