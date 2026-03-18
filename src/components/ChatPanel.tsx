import { useState, useRef, useEffect } from 'react';
import { useStore } from '../store';
import {
  chatAboutSegment,
  editSegment,
} from '../services/gemini';
import { searchChunks } from '../services/sources';
import type { ChatMessage } from '../types';

export default function ChatPanel() {
  const {
    apiKey, segments, selectedIndex, indexedFullText,
    sourceChunks, sourceFiles, sourceText,
    chatMessages, addChatMessage,
    isChatLoading, setIsChatLoading,
    setCurrentEdit, setError, setIsPlaying,
  } = useStore();
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const currentSegment = segments[selectedIndex];
  const allSourceCount = sourceFiles.length + (sourceText.trim() ? 1 : 0);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  if (segments.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-nlm-text-secondary text-sm text-center px-4">
          Generate a video first, then chat about its segments
        </p>
      </div>
    );
  }

  async function handleSend() {
    if (!input.trim() || !currentSegment || isChatLoading) return;

    const sentForIndex = selectedIndex;
    const userMsg: ChatMessage = { role: 'user', content: input.trim() };
    addChatMessage(userMsg);
    setInput('');
    setIsChatLoading(true);

    try {
      let contextText = indexedFullText;
      if (sourceChunks.length > 0) {
        const relevantChunks = await searchChunks(
          apiKey,
          `${currentSegment.narration} ${userMsg.content}`,
          sourceChunks,
          8
        );
        contextText = relevantChunks
          .map((c) => {
            const loc = c.pageNum
              ? `[${c.docName}, page ${c.pageNum}]`
              : `[${c.docName}]`;
            return `${loc}\n${c.text}`;
          })
          .join('\n\n---\n\n');
      }

      if (useStore.getState().selectedIndex !== sentForIndex) return;

      const allMessages = [...chatMessages, userMsg];
      const response = await chatAboutSegment(
        apiKey, currentSegment, contextText, allMessages
      );

      if (useStore.getState().selectedIndex !== sentForIndex) return;

      if (response.isEditRequest) {
        // Clean UX: short confirmation, then generate edit in background
        addChatMessage({ role: 'assistant', content: "On it — generating your edit now..." });
        const edited = await editSegment(
          apiKey, currentSegment, contextText, userMsg.content
        );
        setCurrentEdit({
          originalSegment: currentSegment,
          editedSegment: edited,
          instruction: userMsg.content,
          status: 'reviewing',
        });
      } else {
        addChatMessage(response);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chat failed.');
    } finally {
      setIsChatLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  const [hoveredCite, setHoveredCite] = useState<{ key: string; location: string; excerpt: string } | null>(null);

  /** Render message content with small superscript citation numbers + hover popover */
  function renderContent(text: string, citations?: ChatMessage['citations'], msgIndex?: number) {
    const citList = citations ?? [];

    const parts = text.split(/((?:\[\d+\])+)/g);
    return (
      <span className="whitespace-pre-wrap text-sm leading-relaxed">
        {parts.map((part, i) => {
          const refs = [...part.matchAll(/\[(\d+)\]/g)];
          if (refs.length > 0) {
            return (
              <span key={i}>
                {refs.map((r, j) => {
                  const idx = parseInt(r[1], 10) - 1;
                  const cit = citList[idx];
                  const citeKey = `${msgIndex}-${i}-${j}`;
                  return (
                    <sup
                      key={j}
                      className="text-[9px] text-blue-400 cursor-help ml-0.5 hover:text-blue-300"
                      onMouseEnter={() => cit && setHoveredCite({ key: citeKey, location: cit.location, excerpt: cit.sourceExcerpt })}
                      onMouseLeave={() => setHoveredCite(null)}
                    >
                      {r[1]}
                    </sup>
                  );
                })}
              </span>
            );
          }
          return <span key={i}>{part}</span>;
        })}
      </span>
    );
  }

  return (
    <div className="flex flex-col h-full min-w-0">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden space-y-3 mb-3 min-h-0">
        {chatMessages.length === 0 && (
          <div className="text-xs text-nlm-text-secondary/60 space-y-1 mt-4 px-2">
            <p className="text-nlm-text-secondary">Ask about this segment:</p>
            <p>&bull; "Where does this claim come from?"</p>
            <p>&bull; "Explain this in simpler terms"</p>
            <p>&bull; "Change the statistic to 42%"</p>
          </div>
        )}

        {chatMessages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 overflow-hidden break-words ${
                msg.role === 'user'
                  ? 'bg-nlm-blue/15 text-nlm-text rounded-br-md'
                  : 'bg-nlm-surface text-nlm-text rounded-bl-md'
              }`}
            >
              {renderContent(msg.content, msg.citations, i)}

              {/* Feedback buttons for assistant messages */}
              {msg.role === 'assistant' && (
                <div className="flex items-center gap-2 mt-2 pt-1">
                  <button className="text-nlm-text-secondary/40 hover:text-nlm-text-secondary transition-colors" title="Good response">
                    <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
                      <path d="M4 6.5l2-5h1a2 2 0 012 2V5h2.5a1 1 0 011 1.15l-.75 5A1 1 0 0110.76 12H6a1 1 0 01-1-1V6.5zM3 6H2a1 1 0 00-1 1v4a1 1 0 001 1h1" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <button className="text-nlm-text-secondary/40 hover:text-nlm-text-secondary transition-colors" title="Bad response">
                    <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
                      <path d="M10 7.5l-2 5H7a2 2 0 01-2-2V9H2.5a1 1 0 01-1-1.15l.75-5A1 1 0 013.24 2H8a1 1 0 011 1v4.5zM11 8h1a1 1 0 001-1V3a1 1 0 00-1-1h-1" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </button>
                  <button className="text-nlm-text-secondary/40 hover:text-nlm-text-secondary transition-colors text-[10px]" title="Save to note">
                    <svg width="12" height="12" viewBox="0 0 14 14" fill="none">
                      <path d="M3 2h8a1 1 0 011 1v8a1 1 0 01-1 1H3a1 1 0 01-1-1V3a1 1 0 011-1z" stroke="currentColor" strokeWidth="1" />
                      <path d="M5 2v4l2-1.5L9 6V2" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />
                    </svg>
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {isChatLoading && (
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

      {/* Citation tooltip — fixed at bottom of messages area */}
      {hoveredCite && (
        <div className="mx-1 mb-2 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 pointer-events-none">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-blue-400 mb-1">
            <svg width="10" height="10" viewBox="0 0 14 14" fill="none" className="shrink-0">
              <path d="M3 2h8a1 1 0 011 1v8a1 1 0 01-1 1H3a1 1 0 01-1-1V3a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.2" />
              <path d="M5 5h4M5 7.5h3" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
            </svg>
            {hoveredCite.location}
          </span>
          <span className="block text-[11px] text-slate-300 leading-snug line-clamp-3 italic">"{hoveredCite.excerpt}"</span>
        </div>
      )}

      {/* Input bar */}
      <div className="relative">
        <div className="flex items-center bg-nlm-surface border border-nlm-border rounded-2xl overflow-hidden">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Start typing..."
            disabled={isChatLoading}
            className="flex-1 bg-transparent px-4 py-2.5 text-sm text-nlm-text focus:outline-none placeholder-nlm-text-secondary/50 disabled:opacity-50"
          />
          <div className="flex items-center gap-2 pr-3">
            <span className="text-[10px] text-nlm-text-secondary/50">
              {allSourceCount} source{allSourceCount !== 1 ? 's' : ''}
            </span>
            <button
              onClick={handleSend}
              disabled={isChatLoading || !input.trim()}
              className="p-1.5 rounded-full bg-nlm-blue text-nlm-bg disabled:bg-nlm-surface disabled:text-nlm-text-secondary/30 transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                <path d="M2 7h10M8 3l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
