import { useState, useRef, useEffect } from 'react';
import { useStore } from '../store';
import {
  chatAboutSegment,
  editSegment,
  generateNewSegment,
} from '../services/gemini';
import { searchChunks } from '../services/sources';
import type { ChatMessage } from '../types';
import CitationRenderer from './CitationRenderer';

export default function ChatPanel() {
  const {
    apiKey, segments, selectedIndex, indexedFullText,
    sourceChunks, sourceFiles, sourceText,
    currentEdit,
    chatMessages, addChatMessage,
    isVideoChatLoading, setIsVideoChatLoading,
    setCurrentEdit, setError, deleteSegment, reorderSegments,
    setSelectedIndex, setActiveTab,
    refineEdit,
  } = useStore();
  const [input, setInput] = useState('');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [pendingReorder, setPendingReorder] = useState<number[] | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const currentSegment = segments[selectedIndex];
  const allSourceCount = sourceFiles.length + (sourceText.trim() ? 1 : 0);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // Post feedback message when edit/insert is accepted
  const prevEditStatus = useRef<string | null>(null);
  useEffect(() => {
    const status = currentEdit?.status ?? null;
    if (prevEditStatus.current === 'reviewing' && status === 'accepted') {
      const msg = currentEdit?.type === 'insert'
        ? 'Insert accepted — generating media for the new chapter.'
        : 'Edit accepted — regenerating media for this chapter.';
      addChatMessage({ role: 'assistant', content: msg });
    }
    prevEditStatus.current = status;
  }, [currentEdit?.status, currentEdit?.type, addChatMessage]);

  // Refinement effect — when status goes to 'pending', re-run the edit/insert generation
  const prevRefinement = useRef<{ status?: string; count?: number }>({});
  useEffect(() => {
    const status = currentEdit?.status;
    const count = currentEdit?.refinementCount ?? 0;
    const prev = prevRefinement.current;
    // Only fire when status just became 'pending' and refinementCount changed
    if (status !== 'pending' || (prev.status === 'pending' && prev.count === count)) {
      prevRefinement.current = { status, count };
      return;
    }
    prevRefinement.current = { status, count };

    const edit = currentEdit!;
    (async () => {
      setIsVideoChatLoading(true);
      try {
        // Build source context (same as handleSend)
        const narrationQuery = edit.originalSegment.narration;
        let contextText = indexedFullText;
        if (sourceChunks.length > 0) {
          const relevantChunks = await searchChunks(
            apiKey, `${narrationQuery} ${edit.instruction}`, sourceChunks, 8
          );
          contextText = relevantChunks
            .map((c) => {
              const loc = c.pageNum ? `[${c.docName}, page ${c.pageNum}]` : `[${c.docName}]`;
              return `${loc}\n${c.text}`;
            })
            .join('\n\n---\n\n');
        }

        const allMessages = useStore.getState().chatMessages;
        const currentSegments = useStore.getState().segments;

        if (edit.type === 'insert') {
          const newSeg = await generateNewSegment(
            apiKey, contextText, edit.instruction,
            edit.insertAfterIndex ?? edit.originalSegment.index,
            currentSegments, allMessages
          );
          // Use AI-determined placement (may differ during refinement)
          const actualInsertAfter = newSeg.index - 1;
          const afterSeg = currentSegments[actualInsertAfter] ?? edit.originalSegment;
          setCurrentEdit({
            ...edit,
            editedSegment: newSeg,
            insertAfterIndex: actualInsertAfter,
            originalSegment: afterSeg,
            status: 'reviewing',
          });
        } else {
          const edited = await editSegment(
            apiKey, edit.originalSegment, contextText, edit.instruction, allMessages
          );
          setCurrentEdit({
            ...edit,
            editedSegment: edited,
            status: 'reviewing',
          });
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Refinement failed.');
        // Restore to reviewing so user can try again
        setCurrentEdit({ ...edit, status: 'reviewing' });
      } finally {
        setIsVideoChatLoading(false);
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional: only trigger on status/count change
  }, [currentEdit?.status, currentEdit?.refinementCount]);

  if (segments.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-nlm-text-secondary text-sm text-center px-4">
          Generate a video first, then chat about its chapters
        </p>
      </div>
    );
  }

  const contextSegments = currentSegment ? [currentSegment] : [];

  async function handleSend() {
    if (!input.trim() || contextSegments.length === 0 || isVideoChatLoading) return;

    const userMsg: ChatMessage = { role: 'user', content: input.trim() };
    addChatMessage(userMsg);
    setInput('');
    setIsVideoChatLoading(true);

    try {
      // Build search query from all context segments' narrations
      const narrationQuery = contextSegments.map((s) => s.narration).join(' ');
      let contextText = indexedFullText;
      if (sourceChunks.length > 0) {
        const relevantChunks = await searchChunks(
          apiKey,
          `${narrationQuery} ${userMsg.content}`,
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

      const allMessages = [...chatMessages, userMsg];
      const freshSegments = useStore.getState().segments;
      const selectedIndices = contextSegments.map((s) => s.index);
      const response = await chatAboutSegment(
        apiKey, selectedIndices, contextText, allMessages, freshSegments
      );

      // Mutual exclusivity guard — insert > reorder > delete > edit
      if (response.isInsertRequest) { response.isEditRequest = false; response.isDeleteRequest = false; response.isReorderRequest = false; }
      else if (response.isReorderRequest) { response.isEditRequest = false; response.isDeleteRequest = false; response.isInsertRequest = false; }
      else if (response.isDeleteRequest) { response.isEditRequest = false; }

      if (response.isInsertRequest) {
        // Use AI-determined placement from chatAboutSegment as a hint
        const currentSegments = useStore.getState().segments;
        const aiPlacement = response.insertAfterIndex;
        const suggestedIdx = (aiPlacement != null && aiPlacement >= 0 && aiPlacement < currentSegments.length)
          ? aiPlacement
          : contextSegments[contextSegments.length - 1].index;
        addChatMessage({ role: 'assistant', content: 'Creating a new chapter...' });
        const newSeg = await generateNewSegment(
          apiKey, contextText, userMsg.content, suggestedIdx,
          currentSegments, allMessages
        );
        // Use placement from generateNewSegment (AI-determined via placementIndex)
        const actualInsertAfter = newSeg.index - 1;
        const afterSeg = currentSegments[actualInsertAfter] ?? currentSegments[suggestedIdx];
        setCurrentEdit({
          originalSegment: afterSeg,
          editedSegment: newSeg,
          instruction: userMsg.content,
          status: 'reviewing',
          type: 'insert',
          insertAfterIndex: actualInsertAfter,
        });
        addChatMessage({ role: 'assistant', content: `New chapter "${newSeg.title}" ready for review — placed after chapter ${actualInsertAfter + 1}: "${afterSeg.title}".` });
      } else if (response.isReorderRequest) {
        const order = response.newOrder;
        if (!order || order.length !== freshSegments.length || [...order].sort((a, b) => a - b).some((v, i) => v !== i)) {
          addChatMessage(response);
          addChatMessage({ role: 'assistant', content: "I couldn't determine a valid chapter order. Could you specify the order more clearly?" });
        } else {
          addChatMessage(response);
          setPendingReorder(order);
        }
      } else if (response.isDeleteRequest) {
        // Resolve target segment — AI must specify, no fallback
        if (response.targetSegmentIndex == null || response.targetSegmentIndex < 0 || response.targetSegmentIndex >= freshSegments.length) {
          addChatMessage(response);
          addChatMessage({ role: 'assistant', content: "I couldn't determine which chapter to delete. Could you specify?" });
        } else {
          const deleteTarget = freshSegments[response.targetSegmentIndex];
          setSelectedIndex(response.targetSegmentIndex);
          addChatMessage(response);
          if (useStore.getState().segments.length <= 1) {
            addChatMessage({ role: 'assistant', content: "Can't delete the only remaining chapter." });
          } else {
            setPendingDeleteId(deleteTarget.id);
          }
        }
      } else if (response.isEditRequest) {
        // Resolve target segment — AI must specify, no fallback
        if (response.targetSegmentIndex == null || response.targetSegmentIndex < 0 || response.targetSegmentIndex >= freshSegments.length) {
          addChatMessage(response);
          addChatMessage({ role: 'assistant', content: "I couldn't determine which chapter to modify. Could you specify?" });
        } else {
          const editTarget = freshSegments[response.targetSegmentIndex];
          setSelectedIndex(response.targetSegmentIndex);
          const targetLabel = `Editing chapter ${editTarget.index + 1}: "${editTarget.title}"...`;
          addChatMessage({ role: 'assistant', content: targetLabel });
          const edited = await editSegment(
            apiKey, editTarget, contextText, userMsg.content, allMessages
          );
          setCurrentEdit({
            originalSegment: editTarget,
            editedSegment: edited,
            instruction: userMsg.content,
            status: 'reviewing',
            type: 'edit',
          });
        }
      } else {
        addChatMessage(response);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chat failed.');
    } finally {
      setIsVideoChatLoading(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  return (
    <div className="flex flex-col h-full min-w-0">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden space-y-3 mb-3 min-h-0">
        {chatMessages.length === 0 && (
          <div className="text-xs text-nlm-text-secondary/60 space-y-1 mt-4 px-2">
            <p className="text-nlm-text-secondary">Ask about this chapter:</p>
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
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 break-words ${
                msg.role === 'user'
                  ? 'bg-nlm-blue/15 text-nlm-text rounded-br-md'
                  : 'bg-nlm-surface text-nlm-text rounded-bl-md'
              }`}
            >
              <CitationRenderer text={msg.content} citations={msg.citations} msgIndex={i} />
            </div>
          </div>
        ))}

        {pendingDeleteId !== null && (() => {
          const delIdx = segments.findIndex((s) => s.id === pendingDeleteId);
          const delSeg = delIdx >= 0 ? segments[delIdx] : null;
          if (!delSeg) return null;
          return (
            <div className="flex justify-start">
              <div className="bg-nlm-surface rounded-2xl rounded-bl-md px-4 py-3">
                <p className="text-xs text-nlm-text mb-2">
                  Delete chapter {delIdx + 1} — "{delSeg.title}"?
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => { deleteSegment(delIdx); setPendingDeleteId(null); addChatMessage({ role: 'assistant', content: `Chapter "${delSeg.title}" deleted.` }); }}
                    className="bg-red-600 hover:bg-red-700 text-white text-xs px-3 py-1 rounded transition-colors"
                  >
                    Delete
                  </button>
                  <button
                    onClick={() => { setPendingDeleteId(null); addChatMessage({ role: 'assistant', content: 'Deletion cancelled.' }); }}
                    className="bg-nlm-surface border border-nlm-border hover:bg-nlm-hover text-nlm-text text-xs px-3 py-1 rounded transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {pendingReorder !== null && (() => {
          const orderPreview = pendingReorder
            .map((oldIdx, newPos) => segments[oldIdx] ? `${newPos + 1}. "${segments[oldIdx].title}"` : `${newPos + 1}. ???`)
            .join('\n');
          return (
            <div className="flex justify-start">
              <div className="bg-nlm-surface rounded-2xl rounded-bl-md px-4 py-3">
                <p className="text-xs text-nlm-text mb-1">Reorder chapters to:</p>
                <pre className="text-[11px] text-nlm-text-secondary mb-2 whitespace-pre-wrap">{orderPreview}</pre>
                <div className="flex gap-2">
                  <button
                    onClick={() => { reorderSegments(pendingReorder); setPendingReorder(null); addChatMessage({ role: 'assistant', content: 'Chapters reordered.' }); }}
                    className="bg-nlm-blue hover:bg-nlm-blue/80 text-white text-xs px-3 py-1 rounded transition-colors"
                  >
                    Apply
                  </button>
                  <button
                    onClick={() => { setPendingReorder(null); addChatMessage({ role: 'assistant', content: 'Reorder cancelled.' }); }}
                    className="bg-nlm-surface border border-nlm-border hover:bg-nlm-hover text-nlm-text text-xs px-3 py-1 rounded transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {isVideoChatLoading && (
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
      <div className="relative">
        <div className="flex items-center bg-nlm-surface-dim border border-nlm-border rounded-2xl overflow-hidden">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Start typing..."
            disabled={isVideoChatLoading}
            className="flex-1 bg-transparent px-4 py-2.5 text-sm text-nlm-text focus:outline-none placeholder-nlm-text-secondary/50 disabled:opacity-50"
          />
          <div className="flex items-center gap-2 pr-3">
            <span className="text-[10px] text-nlm-muted">
              {allSourceCount} source{allSourceCount !== 1 ? 's' : ''}
            </span>
            <button
              onClick={handleSend}
              disabled={isVideoChatLoading || !input.trim()}
              className="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center disabled:bg-nlm-surface disabled:text-nlm-muted transition-colors"
            >
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
