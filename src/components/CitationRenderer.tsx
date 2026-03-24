import { useState, useRef } from 'react';
import type { ChatMessage } from '../types';

interface Props {
  text: string;
  citations?: ChatMessage['citations'];
  msgIndex?: number;
}

export default function CitationRenderer({ text, citations, msgIndex }: Props) {
  const [hoveredCite, setHoveredCite] = useState<{ key: string; location: string; excerpt: string } | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ top: number; left: number } | null>(null);
  const citList = citations ?? [];
  const parts = text.split(/((?:\[\d+\])+)/g);
  const hoverTimeoutRef = useRef<number>(0);

  function handleMouseEnter(e: React.MouseEvent, citeKey: string, idx: number) {
    const cit = citList[idx];
    if (!cit) return;
    clearTimeout(hoverTimeoutRef.current);
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    const tooltipWidth = 256;
    const tooltipHeight = 120;
    let top = rect.bottom + 4;
    let left = Math.max(8, rect.left - 100);
    // Clamp to sidebar container if available, otherwise viewport
    const container = (e.target as HTMLElement).closest('.pane-container');
    const bounds = container ? container.getBoundingClientRect() : { right: window.innerWidth, bottom: window.innerHeight, left: 0 };
    if (left + tooltipWidth > bounds.right - 8) {
      left = bounds.right - tooltipWidth - 8;
    }
    if (left < bounds.left + 4) {
      left = bounds.left + 4;
    }
    if (top + tooltipHeight > bounds.bottom) {
      top = rect.top - tooltipHeight - 4;
    }
    setTooltipPos({ top, left });
    setHoveredCite({ key: citeKey, location: cit.location, excerpt: cit.sourceExcerpt });
  }

  function handleMouseLeave() {
    hoverTimeoutRef.current = window.setTimeout(() => {
      setHoveredCite(null);
      setTooltipPos(null);
    }, 200);
  }

  function handleTooltipEnter() {
    clearTimeout(hoverTimeoutRef.current);
  }

  function handleTooltipLeave() {
    setHoveredCite(null);
    setTooltipPos(null);
  }

  return (
    <>
      <span className="whitespace-pre-wrap text-sm leading-relaxed">
        {parts.map((part, i) => {
          const refs = [...part.matchAll(/\[(\d+)\]/g)];
          if (refs.length > 0) {
            return (
              <span key={i}>
                {refs.map((r, j) => {
                  const idx = parseInt(r[1], 10) - 1;
                  const citeKey = `${msgIndex}-${i}-${j}`;
                  return (
                    <span
                      key={j}
                      className="inline-block px-0.5 cursor-help"
                      onMouseEnter={(e) => handleMouseEnter(e, citeKey, idx)}
                      onMouseLeave={handleMouseLeave}
                    >
                      <sup className="text-[9px] text-nlm-blue hover:text-nlm-blue-bright">
                        {r[1]}
                      </sup>
                    </span>
                  );
                })}
              </span>
            );
          }
          return <span key={i}>{part}</span>;
        })}
      </span>
      {hoveredCite && tooltipPos && (
        <div
          className="fixed z-50 w-[16rem] bg-nlm-surface-dim border border-nlm-border rounded-xl px-3 py-2.5 shadow-lg overflow-hidden"
          style={{ top: tooltipPos.top, left: tooltipPos.left }}
          onMouseEnter={handleTooltipEnter}
          onMouseLeave={handleTooltipLeave}
        >
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-nlm-blue mb-1 min-w-0">
            <span className="material-symbols-outlined text-xs shrink-0">description</span>
            <span className="truncate">{hoveredCite.location}</span>
          </span>
          <span className="block text-[11px] text-nlm-text-secondary leading-snug line-clamp-3 italic">"{hoveredCite.excerpt}"</span>
        </div>
      )}
    </>
  );
}
