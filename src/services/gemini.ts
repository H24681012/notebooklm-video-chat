import { GoogleGenAI, Type } from '@google/genai';
import type { Segment, ChatMessage, Citation } from '../types';

function getClient(apiKey: string) {
  return new GoogleGenAI({ apiKey });
}

/** Safely parse JSON from API response, throwing a clear error on failure. */
function safeJsonParse<T>(text: string | undefined, fallback: string): T {
  const raw = text ?? fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    throw new Error(`API returned invalid JSON: ${raw.slice(0, 200)}`);
  }
}

// ── 1. Generate Segment Plan ───────────────────────────────────────────

export async function generateSegments(
  apiKey: string,
  sourceText: string,
): Promise<Segment[]> {
  const ai = getClient(apiKey);

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: sourceText,
    config: {
      systemInstruction:
        'You are an educational video producer. Break the source material into 15-20 segments for a ~3 minute video. ' +
        'Each segment should be about 10-12 seconds of narration. ' +
        'Write narration in an engaging, conversational, energetic tone — like a great science communicator (think Kurzgesagt or 3Blue1Brown). ' +
        'Avoid dry academic language. Use vivid descriptions, analogies, and hooks. ' +
        'Each segment needs:\n' +
        '- title: short segment title\n' +
        '- narration: the spoken script (engaging, 2-3 sentences, ~25-35 words)\n' +
        '- keyPoints: 2-3 bullet points shown as visual text\n' +
        '- imagePrompt: a vivid visual description for AI image generation — describe a specific scene, illustration, or infographic that would accompany this segment (e.g. "A colorful cross-section diagram of a cell showing mitochondria glowing with energy, digital art style"). Make it visually striking.\n' +
        '- citations: source references with claim, verbatim sourceExcerpt, and location\n' +
        '- durationSeconds: estimated narration duration (10-12 seconds typically)',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            narration: { type: Type.STRING },
            keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
            imagePrompt: { type: Type.STRING },
            citations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  claim: { type: Type.STRING },
                  sourceExcerpt: { type: Type.STRING },
                  location: { type: Type.STRING },
                },
                required: ['claim', 'sourceExcerpt', 'location'],
              },
            },
            durationSeconds: { type: Type.NUMBER },
          },
          required: [
            'title',
            'narration',
            'keyPoints',
            'imagePrompt',
            'citations',
            'durationSeconds',
          ],
        },
      },
    },
  });

  const raw = safeJsonParse<Array<{
    title: string;
    narration: string;
    keyPoints: string[];
    imagePrompt: string;
    citations: Citation[];
    durationSeconds: number;
  }>>(response.text, '[]');

  return raw.map((seg, i) => ({
    ...seg,
    id: `seg-${i}`,
    index: i,
    durationSeconds: Math.max(seg.durationSeconds || 10, 5),
    mediaStatus: 'pending' as const,
  }));
}

// ── 2. Generate Image for a Segment (Nano Banana) ──────────────────────

export async function generateSegmentImage(
  apiKey: string,
  segment: Segment
): Promise<string> {
  const ai = getClient(apiKey);

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-image-preview',
    contents: `Create a visually striking, high-quality illustration for an educational video segment. Style: modern, clean, vibrant colors, digital art. Description: ${segment.imagePrompt}`,
    config: {
      responseModalities: ['TEXT', 'IMAGE'],
    },
  });

  const parts = response.candidates?.[0]?.content?.parts;
  if (!parts) throw new Error('No response parts from image generation');

  for (const part of parts) {
    if (part.inlineData?.data) {
      const mimeType = part.inlineData.mimeType ?? 'image/png';
      return `data:${mimeType};base64,${part.inlineData.data}`;
    }
  }

  throw new Error('No image data in response');
}

// ── 3. Generate Audio Narration for a Segment (Gemini TTS) ─────────────

/** Convert raw PCM 16-bit 24kHz mono to a playable WAV data URL. */
function pcmToWavDataUrl(base64Pcm: string): string {
  const pcm = Uint8Array.from(atob(base64Pcm), (c) => c.charCodeAt(0));
  const sampleRate = 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = pcm.length;
  const headerSize = 44;

  const buffer = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(buffer);

  // RIFF header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, 'WAVE');

  // fmt chunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);

  // data chunk
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);
  new Uint8Array(buffer, headerSize).set(pcm);

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export async function generateSegmentAudio(
  apiKey: string,
  segment: Segment
): Promise<string> {
  const ai = getClient(apiKey);

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-preview-tts',
    contents: [
      {
        role: 'user' as const,
        parts: [
          {
            text: `Say in an engaging, enthusiastic, clear educational tone — like a great documentary narrator: ${segment.narration}`,
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Enceladus' },
        },
      },
    },
  });

  const audioData =
    response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
  if (!audioData) throw new Error('No audio data in TTS response');

  return pcmToWavDataUrl(audioData);
}

// ── 4. Generate Media for All Segments (images + audio in parallel) ────

export async function generateAllMedia(
  apiKey: string,
  segments: Segment[],
  onSegmentReady: (
    index: number,
    update: { imageUrl?: string; audioUrl?: string; mediaStatus: Segment['mediaStatus'] }
  ) => void,
  onProgress: (msg: string) => void
): Promise<void> {
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    onProgress(`Generating media ${i + 1}/${segments.length}: "${seg.title}"`);
    onSegmentReady(i, { mediaStatus: 'generating' });

    try {
      // Generate image first, then audio (avoid rate limits)
      const imageUrl = await generateSegmentImage(apiKey, seg);
      // Small delay to avoid TTS rate limits
      await new Promise((r) => setTimeout(r, 1500));
      const audioUrl = await generateSegmentAudio(apiKey, seg);
      onSegmentReady(i, { imageUrl, audioUrl, mediaStatus: 'ready' });
    } catch (err) {
      console.error(`Media generation failed for segment ${i}:`, err);
      onSegmentReady(i, { mediaStatus: 'failed' });
    }

    // Rate limit buffer between segments
    if (i < segments.length - 1) {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

// ── 5. Chat About a Segment ────────────────────────────────────────────

export async function chatAboutSegment(
  apiKey: string,
  segment: Segment,
  sourceText: string,
  messages: ChatMessage[]
): Promise<ChatMessage> {
  const ai = getClient(apiKey);

  const conversationHistory = messages.map((m) => ({
    role: m.role === 'user' ? ('user' as const) : ('model' as const),
    parts: [{ text: m.content }],
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: conversationHistory,
    config: {
      systemInstruction:
        'You are a knowledgeable assistant. The user is watching an educational video and has selected a specific segment.\n\n' +
        `CURRENT SEGMENT:\nTitle: ${segment.title}\nNarration: ${segment.narration}\nKey Points: ${segment.keyPoints.join(', ')}\n\n` +
        'RELEVANT SOURCE PASSAGES (each tagged with [document, page]):\n' +
        `${sourceText}\n\n` +
        'INSTRUCTIONS:\n' +
        '- Answer the user\'s question about this segment.\n' +
        '- CITATION FORMAT: Use numbered references [1], [2], [3] etc. in the "content" text to mark cited claims. ' +
        'Each number corresponds to the citation at that index in the "citations" array (1-indexed). ' +
        'NEVER put filenames, page numbers, or parenthetical references in the content text — ONLY use [1], [2] etc.\n' +
        '- Example content: "Football can be modeled as a two-person zero-sum game [1]. The offense chooses to run or pass [2]."\n' +
        '- Each citation in the array must have: claim (what is being cited), sourceExcerpt (VERBATIM quote from the source), ' +
        'location (MUST include the source document name AND page number, e.g. "report.pdf, page 3" or "lecture-notes.pdf, page 12"). ' +
        'The location tags are visible from the source passages above — use them exactly.\n' +
        '- If the user asks to change, modify, edit, or replace the segment content (e.g. "use this explanation", "change the statistic", "modify the video with..."), ' +
        'set isEditRequest to true AND write a helpful response like "Sure, I\'ll update this segment with the new explanation." ' +
        'NEVER mention isEditRequest, JSON fields, or internal mechanics in the content — respond naturally as a helpful assistant.\n',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          content: { type: Type.STRING },
          isEditRequest: { type: Type.BOOLEAN },
          citations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                claim: { type: Type.STRING },
                sourceExcerpt: { type: Type.STRING },
                location: { type: Type.STRING },
              },
              required: ['claim', 'sourceExcerpt', 'location'],
            },
          },
        },
        required: ['content', 'isEditRequest'],
      },
    },
  });

  const parsed = safeJsonParse<{
    content: string;
    isEditRequest: boolean;
    citations?: Citation[];
  }>(response.text, '{}');

  return {
    role: 'assistant',
    content: parsed.content,
    citations: parsed.citations,
    isEditRequest: parsed.isEditRequest,
  };
}

// ── 6. Edit a Segment ──────────────────────────────────────────────────

export async function editSegment(
  apiKey: string,
  segment: Segment,
  sourceText: string,
  instruction: string
): Promise<Segment> {
  const ai = getClient(apiKey);

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents:
      `CURRENT SEGMENT:\n${JSON.stringify(segment, null, 2)}\n\n` +
      `SOURCE MATERIAL:\n${sourceText}\n\n` +
      `EDIT INSTRUCTION: ${instruction}`,
    config: {
      systemInstruction:
        'You are a video editor. Modify this segment based on the user\'s instruction. ' +
        'Keep the same JSON format. Ensure all claims are grounded in the source material. ' +
        'Return the complete modified segment including an imagePrompt for the visual.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          narration: { type: Type.STRING },
          keyPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
          imagePrompt: { type: Type.STRING },
          citations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                claim: { type: Type.STRING },
                sourceExcerpt: { type: Type.STRING },
                location: { type: Type.STRING },
              },
              required: ['claim', 'sourceExcerpt', 'location'],
            },
          },
          durationSeconds: { type: Type.NUMBER },
        },
        required: [
          'title',
          'narration',
          'keyPoints',
          'imagePrompt',
          'citations',
          'durationSeconds',
        ],
      },
    },
  });

  const parsed = safeJsonParse<Omit<
    Segment,
    'id' | 'index' | 'mediaStatus'
  >>(response.text, '{}');

  return {
    ...parsed,
    id: segment.id,
    index: segment.index,
    durationSeconds: Math.max(parsed.durationSeconds || 10, 5),
    mediaStatus: 'pending',
  };
}
