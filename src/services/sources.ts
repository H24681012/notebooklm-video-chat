import { GoogleGenAI } from '@google/genai';
import * as pdfjsLib from 'pdfjs-dist';
import type { SourceFile, SourceChunk } from '../types';

// Configure pdf.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

// ── Text Extraction ────────────────────────────────────────────────────

async function extractTextFromPdf(
  base64: string
): Promise<{ pageNum: number; text: string }[]> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);

  const pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  const pages: { pageNum: number; text: string }[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length > 10) {
      pages.push({ pageNum: i, text });
    }
  }
  return pages;
}

function extractTextFromPlaintext(base64: string): string {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8').decode(bytes);
}

export async function extractText(
  file: SourceFile
): Promise<{ fullText: string; pages?: { pageNum: number; text: string }[] }> {
  if (file.mimeType === 'application/pdf') {
    const pages = await extractTextFromPdf(file.base64);
    return {
      fullText: pages.map((p) => p.text).join('\n\n'),
      pages,
    };
  }

  if (file.mimeType.startsWith('text/')) {
    const text = extractTextFromPlaintext(file.base64);
    return { fullText: text };
  }

  // For images/audio/video — return placeholder, Gemini handles them directly
  return { fullText: `[${file.mimeType} file: ${file.name}]` };
}

// ── Chunking ───────────────────────────────────────────────────────────

const CHUNK_SIZE = 500; // ~500 chars per chunk
const CHUNK_OVERLAP = 100;

export function chunkDocument(
  docName: string,
  fullText: string,
  pages?: { pageNum: number; text: string }[]
): SourceChunk[] {
  const chunks: SourceChunk[] = [];
  let chunkId = 0;

  if (pages && pages.length > 0) {
    // PDF: chunk by page, then sub-chunk large pages
    for (const page of pages) {
      const subChunks = splitIntoChunks(page.text, CHUNK_SIZE, CHUNK_OVERLAP);
      for (const text of subChunks) {
        chunks.push({
          id: `${docName}-p${page.pageNum}-c${chunkId++}`,
          docName,
          pageNum: page.pageNum,
          text,
        });
      }
    }
  } else {
    // Plain text: chunk by paragraphs then by size
    const paragraphs = fullText.split(/\n\s*\n/);
    for (const para of paragraphs) {
      if (para.trim().length < 20) continue;
      const subChunks = splitIntoChunks(para.trim(), CHUNK_SIZE, CHUNK_OVERLAP);
      for (const text of subChunks) {
        chunks.push({
          id: `${docName}-c${chunkId++}`,
          docName,
          text,
        });
      }
    }
  }

  return chunks;
}

function splitIntoChunks(
  text: string,
  maxLen: number,
  overlap: number
): string[] {
  if (text.length <= maxLen) return [text];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    chunks.push(text.slice(start, start + maxLen));
    start += maxLen - overlap;
  }
  return chunks;
}

// ── Embedding ──────────────────────────────────────────────────────────

export async function embedChunks(
  apiKey: string,
  chunks: SourceChunk[],
  onProgress?: (msg: string) => void
): Promise<SourceChunk[]> {
  const ai = new GoogleGenAI({ apiKey });

  // Batch embed (API supports multiple texts per call)
  const BATCH_SIZE = 20;
  const embedded = [...chunks];

  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    onProgress?.(`Embedding chunks ${i + 1}-${Math.min(i + BATCH_SIZE, chunks.length)} of ${chunks.length}...`);

    const result = await ai.models.embedContent({
      model: 'gemini-embedding-001',
      contents: batch.map((c) => c.text),
      config: {
        taskType: 'RETRIEVAL_DOCUMENT',
      },
    });

    const embeddings = result.embeddings;
    if (embeddings) {
      for (let j = 0; j < batch.length; j++) {
        const idx = i + j;
        embedded[idx] = {
          ...embedded[idx],
          embedding: embeddings[j].values ?? undefined,
        };
      }
    }

    // Rate limit between batches
    if (i + BATCH_SIZE < chunks.length) {
      await new Promise((r) => setTimeout(r, 500));
    }
  }

  return embedded;
}

// ── Semantic Search ────────────────────────────────────────────────────

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  return magA > 0 && magB > 0 ? dot / (Math.sqrt(magA) * Math.sqrt(magB)) : 0;
}

export async function searchChunks(
  apiKey: string,
  query: string,
  chunks: SourceChunk[],
  topK: number = 5
): Promise<SourceChunk[]> {
  const ai = new GoogleGenAI({ apiKey });

  const result = await ai.models.embedContent({
    model: 'gemini-embedding-001',
    contents: query,
    config: {
      taskType: 'RETRIEVAL_QUERY',
    },
  });

  const queryEmbedding = result.embeddings?.[0]?.values;
  if (!queryEmbedding) return chunks.slice(0, topK);

  const scored = chunks
    .filter((c) => c.embedding)
    .map((c) => ({
      chunk: c,
      score: cosineSimilarity(queryEmbedding, c.embedding!),
    }))
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, topK).map((s) => s.chunk);
}

// ── Full Indexing Pipeline ─────────────────────────────────────────────

export async function indexSources(
  apiKey: string,
  sourceText: string,
  sourceFiles: SourceFile[],
  onProgress?: (msg: string) => void
): Promise<{ chunks: SourceChunk[]; fullText: string }> {
  let allChunks: SourceChunk[] = [];
  let fullText = '';

  // Extract text from uploaded files
  for (const file of sourceFiles) {
    onProgress?.(`Extracting text from ${file.name}...`);
    const extracted = await extractText(file);
    fullText += extracted.fullText + '\n\n';
    const chunks = chunkDocument(file.name, extracted.fullText, extracted.pages);
    allChunks = [...allChunks, ...chunks];
  }

  // Chunk pasted text
  if (sourceText.trim()) {
    fullText += sourceText;
    const chunks = chunkDocument('pasted-text', sourceText);
    allChunks = [...allChunks, ...chunks];
  }

  // Embed all chunks
  if (allChunks.length > 0) {
    onProgress?.(`Embedding ${allChunks.length} chunks...`);
    allChunks = await embedChunks(apiKey, allChunks, onProgress);
  }

  return { chunks: allChunks, fullText: fullText.trim() };
}
