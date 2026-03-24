import { useState, useRef, useEffect } from 'react';
import { useStore } from '../store';
import { chatAboutSources } from '../services/gemini';
import { indexSources, searchChunks } from '../services/sources';
import type { ChatMessage } from '../types';
import CitationRenderer from './CitationRenderer';

export default function SourceChatPanel() {
  const {
    apiKey, sourceChunks, sourceFiles, sourceText,
    indexedFullText, setIndexedFullText,
    setSourceChunks, setIsIndexing, setIndexProgress,
    isIndexing, indexProgress,
    sourceChatMessages, addSourceChatMessage,
    isSourceChatLoading, setIsSourceChatLoading,
    setError,
  } = useStore();
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const sourceCount = sourceFiles.length + (sourceText.trim() ? 1 : 0);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [sourceChatMessages]);

  async function ensureIndexed(): Promise<string> {
    if (indexedFullText) return indexedFullText;
    if (!apiKey.trim()) throw new Error('Please enter your Gemini API key in Settings.');
    setIsIndexing(true);
    setIndexProgress('Indexing sources...');
    try {
      const { chunks, fullText } = await indexSources(apiKey, sourceText, sourceFiles, (msg) => setIndexProgress(msg));
      setSourceChunks(chunks);
      setIndexedFullText(fullText);
      return fullText;
    } finally {
      setIsIndexing(false);
      setIndexProgress('');
    }
  }

  async function handleSend(overrideInput?: string) {
    const text = overrideInput ?? input;
    if (!text.trim() || isSourceChatLoading) return;

    const userMsg: ChatMessage = { role: 'user', content: text.trim() };
    addSourceChatMessage(userMsg);
    setInput('');
    setIsSourceChatLoading(true);

    try {
      const fullText = await ensureIndexed();

      let contextText = fullText;
      const chunks = useStore.getState().sourceChunks;
      if (chunks.length > 0) {
        const relevantChunks = await searchChunks(apiKey, userMsg.content, chunks, 8);
        contextText = relevantChunks
          .map((c) => {
            const loc = c.pageNum ? `[${c.docName}, page ${c.pageNum}]` : `[${c.docName}]`;
            return `${loc}\n${c.text}`;
          })
          .join('\n\n---\n\n');
      }

      const allMessages = [...sourceChatMessages, userMsg];
      const response = await chatAboutSources(apiKey, contextText, allMessages);
      addSourceChatMessage(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chat failed.');
    } finally {
      setIsSourceChatLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden space-y-3 px-6 py-4 min-h-0">
        {sourceChatMessages.length === 0 && !isIndexing && (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <span className="material-symbols-outlined text-nlm-border text-4xl mb-4">auto_awesome</span>
            <h3 className="text-lg font-headline font-bold text-white mb-2">Ask about your sources</h3>
            <p className="text-sm text-nlm-text-secondary max-w-sm">
              NotebookLM can answer questions, summarize content, and find connections across your uploaded sources.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {['Summarize the key points', 'What are the main arguments?', 'Explain the methodology'].map((q) => (
                <button
                  key={q}
                  onClick={() => handleSend(q)}
                  className="px-3 py-1.5 rounded-full border border-nlm-border text-xs text-nlm-text-secondary hover:bg-nlm-hover hover:text-white transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {isIndexing && sourceChatMessages.length === 0 && (
          <div className="flex items-center justify-center h-full">
            <div className="flex items-center gap-3">
              <span className="w-5 h-5 border-2 border-nlm-blue border-t-transparent rounded-full animate-spin" />
              <span className="text-sm text-nlm-blue">{indexProgress}</span>
            </div>
          </div>
        )}

        {sourceChatMessages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[75%] rounded-2xl px-4 py-2.5 overflow-hidden break-words ${
                msg.role === 'user'
                  ? 'bg-nlm-blue/15 text-nlm-text rounded-br-md'
                  : 'bg-nlm-surface text-nlm-text rounded-bl-md'
              }`}
            >
              <CitationRenderer text={msg.content} citations={msg.citations} msgIndex={i} />
            </div>
          </div>
        ))}

        {isSourceChatLoading && (
          <div className="flex justify-start">
            <div className="bg-nlm-surface rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-2">
              <span className="w-2 h-2 bg-nlm-text-secondary/40 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
              <span className="w-2 h-2 bg-nlm-text-secondary/40 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
              <span className="w-2 h-2 bg-nlm-text-secondary/40 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input bar */}
      <div className="px-6 pb-4 pt-2">
        <div className="flex items-center bg-nlm-surface-dim border border-nlm-border rounded-2xl overflow-hidden">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about your sources..."
            disabled={isSourceChatLoading || isIndexing}
            className="flex-1 bg-transparent px-4 py-3 text-sm text-nlm-text focus:outline-none placeholder-nlm-text-secondary/50 disabled:opacity-50"
          />
          <div className="flex items-center gap-2 pr-3">
            <span className="text-[10px] text-nlm-muted">
              {sourceCount} source{sourceCount !== 1 ? 's' : ''}
            </span>
            <button
              onClick={() => handleSend()}
              disabled={isSourceChatLoading || isIndexing || !input.trim()}
              className="w-8 h-8 rounded-full bg-white text-black flex items-center justify-center disabled:bg-nlm-surface disabled:text-nlm-muted transition-colors"
            >
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </div>
        <p className="text-[10px] text-center text-nlm-muted mt-2">NotebookLM can be inaccurate; please double check its responses.</p>
      </div>
    </div>
  );
}
