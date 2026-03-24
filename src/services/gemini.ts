import { GoogleGenAI, Type } from '@google/genai';
import type { Segment, ChatMessage, Citation } from '../types';

export function getClient(apiKey: string) {
  const key = apiKey && apiKey !== 'ENV' ? apiKey : import.meta.env.VITE_GEMINI_API_KEY || apiKey;
  return new GoogleGenAI({ apiKey: key });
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
  customizationPrompt?: string,
): Promise<Segment[]> {
  const ai = getClient(apiKey);

  const customNote = customizationPrompt?.trim()
    ? `\n\nADDITIONAL INSTRUCTIONS FROM THE USER:\n${customizationPrompt.trim()}\n`
    : '';

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: sourceText,
    config: {
      systemInstruction:
        'You are an educational video producer. Break the source material into 5-6 segments for a ~1 minute video. ' +
        'Each segment should be about 10-12 seconds of narration. ' +
        'Write narration in an engaging, conversational, energetic tone — like a great science communicator (think Kurzgesagt or 3Blue1Brown). ' +
        'Avoid dry academic language. Use vivid descriptions, analogies, and hooks. ' +
        'Write narrations that flow naturally into each other — use transitional phrases between segments (e.g. "Now let\'s explore...", "Building on this...", "With that foundation...") so the video feels like one cohesive narrative, not disconnected slides. ' +
        'Each segment needs:\n' +
        '- title: short segment title\n' +
        '- narration: the spoken script (engaging, 2-3 sentences, ~25-35 words)\n' +
        '- keyPoints: 2-3 bullet points shown as visual text\n' +
        '- imagePrompt: a vivid visual description for AI image generation — describe a specific scene, illustration, or infographic that would accompany this segment (e.g. "A colorful cross-section diagram of a cell showing mitochondria glowing with energy, digital art style"). Make it visually striking.\n' +
        '- citations: source references with claim, verbatim sourceExcerpt, and location\n' +
        '- durationSeconds: estimated narration duration (10-12 seconds typically)' +
        customNote,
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

  if (raw.length === 0) {
    throw new Error('AI returned no chapters. Try again or adjust your source material.');
  }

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
function pcmToWavDataUrl(base64Pcm: string): { url: string; duration: number } {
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
  const numSamples = pcm.length / (bitsPerSample / 8);
  const duration = numSamples / sampleRate;
  return { url: URL.createObjectURL(blob), duration };
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export async function generateSegmentAudio(
  apiKey: string,
  segment: Segment
): Promise<{ url: string; duration: number }> {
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
    update: { imageUrl?: string; audioUrl?: string; durationSeconds?: number; mediaStatus: Segment['mediaStatus'] }
  ) => void,
  onProgress: (msg: string) => void,
  signal?: AbortSignal
): Promise<void> {
  for (let i = 0; i < segments.length; i++) {
    if (signal?.aborted) return;

    const seg = segments[i];
    onProgress(`Generating media ${i + 1}/${segments.length}: "${seg.title}"`);
    onSegmentReady(i, { mediaStatus: 'generating' });

    try {
      const imageUrl = await generateSegmentImage(apiKey, seg);
      if (signal?.aborted) return;
      await new Promise((r) => setTimeout(r, 1500));
      if (signal?.aborted) return;
      const audio = await generateSegmentAudio(apiKey, seg);
      if (signal?.aborted) return;
      onSegmentReady(i, { imageUrl, audioUrl: audio.url, durationSeconds: audio.duration, mediaStatus: 'ready' });
    } catch (err) {
      if (signal?.aborted) return;
      console.error(`Media generation failed for segment ${i}:`, err);
      onSegmentReady(i, { mediaStatus: 'failed' });
    }

    if (i < segments.length - 1) {
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
}

// ── 5a. General Chat About Sources ────────────────────────────────────

export async function chatAboutSources(
  apiKey: string,
  sourceText: string,
  messages: ChatMessage[]
): Promise<ChatMessage> {
  const ai = getClient(apiKey);

  const recentMessages = messages.slice(-20);
  const conversationHistory = recentMessages.map((m) => ({
    role: m.role === 'user' ? ('user' as const) : ('model' as const),
    parts: [{ text: m.content }],
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: conversationHistory,
    config: {
      systemInstruction:
        'You are a knowledgeable assistant helping a user understand their uploaded source material.\n\n' +
        'RELEVANT SOURCE PASSAGES (each tagged with [document, page]):\n' +
        `${sourceText}\n\n` +
        'INSTRUCTIONS:\n' +
        '- Answer the user\'s question based on the source material.\n' +
        '- CITATION FORMAT: Use numbered references [1], [2], [3] etc. in the "content" text to mark cited claims. ' +
        'Each number corresponds to the citation at that index in the "citations" array (1-indexed). ' +
        'NEVER put filenames, page numbers, or parenthetical references in the content text — ONLY use [1], [2] etc.\n' +
        '- Each citation in the array must have: claim (what is being cited), sourceExcerpt (VERBATIM quote from the source), ' +
        'location (MUST include the source document name AND page number, e.g. "report.pdf, page 3" or "lecture-notes.pdf, page 12").\n' +
        '- Be concise, informative, and helpful.\n',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          content: { type: Type.STRING },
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
        required: ['content'],
      },
    },
  });

  const parsed = safeJsonParse<{
    content: string;
    citations?: Citation[];
  }>(response.text, '{}');

  if (!parsed.content) throw new Error('AI response missing content. Please try again.');

  return {
    role: 'assistant',
    content: parsed.content,
    citations: parsed.citations,
  };
}

// ── 5b. Chat About a Segment ──────────────────────────────────────────

export async function chatAboutSegment(
  apiKey: string,
  selectedIndices: number[],
  sourceText: string,
  messages: ChatMessage[],
  allSegments: Segment[]
): Promise<ChatMessage> {
  const ai = getClient(apiKey);

  // Build unified segment list — every segment gets equal detail
  const segmentList = allSegments
    .map((s) => {
      const viewing = selectedIndices.includes(s.index) ? ' (currently viewing)' : '';
      return `  [index=${s.index}] "${s.title}"${viewing} — Narration: ${s.narration} | Key Points: ${s.keyPoints.join(', ')}`;
    })
    .join('\n');

  // Keep only the last 20 messages to avoid exceeding context window
  const recentMessages = messages.slice(-20);
  const conversationHistory = recentMessages.map((m) => ({
    role: m.role === 'user' ? ('user' as const) : ('model' as const),
    parts: [{ text: m.content }],
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: conversationHistory,
    config: {
      systemInstruction:
        `You are a knowledgeable assistant. The user is watching an educational video with ${allSegments.length} chapters.\n\n` +
        `VIDEO CHAPTERS (${allSegments.length} total):\n${segmentList}\n\n` +
        'RELEVANT SOURCE PASSAGES (each tagged with [document, page]):\n' +
        `${sourceText}\n\n` +
        'INSTRUCTIONS:\n' +
        '- MUTUAL EXCLUSIVITY: At most ONE of isEditRequest/isDeleteRequest/isInsertRequest/isReorderRequest can be true. All others MUST be false.\n\n' +
        '- INTENT CLASSIFICATION — check in this order:\n' +
        '  1. QUESTION: User is asking about content, requesting an explanation, or chatting → ALL flags false\n' +
        '     - "Can you explain X?" → QUESTION\n' +
        '     - "What does this mean?" → QUESTION\n' +
        '     - "Tell me more about X" → QUESTION (they want information, not a video change)\n' +
        '     - "Why is X important?" → QUESTION\n' +
        '  2. INSERT: User explicitly asks to ADD/CREATE a NEW chapter → isInsertRequest=true\n' +
        '  3. REORDER: User wants to MOVE/SWAP/REARRANGE chapters → isReorderRequest=true\n' +
        '  4. DELETE: User wants to REMOVE a chapter → isDeleteRequest=true\n' +
        '  5. EDIT: User explicitly asks to CHANGE/MODIFY/UPDATE chapter content → isEditRequest=true\n\n' +
        '- DISAMBIGUATION EXAMPLES:\n' +
        '  "Add a section about X" → INSERT (new topic)\n' +
        '  "Add more detail about X" → EDIT (expanding existing content)\n' +
        '  "Include a chapter on Y" → INSERT (new chapter)\n' +
        '  "Include more statistics" → EDIT (modifying existing)\n' +
        '  "Create a new part about Z" → INSERT\n' +
        '  "Make this chapter longer" → EDIT\n' +
        '  "Move the intro to after chapter 3" → REORDER\n' +
        '  "Swap chapters 2 and 4" → REORDER\n\n' +
        'CLASSIFICATION GUIDE:\n' +
        '- If the user is ASKING about content ("explain X", "what does this mean", "tell me about Y", "why is X important") → QUESTION. Do not treat information requests as edit requests.\n' +
        '- If the user is COMMANDING a change ("change X to Y", "make this shorter", "use this explanation in the video", "update the intro") → EDIT/INSERT/DELETE/REORDER as appropriate. Be confident — don\'t ask for confirmation when the intent is obvious.\n' +
        '- ANSWER-THEN-OFFER: When answering a question, if your answer could naturally lead to a video modification, end your response with a brief suggestion like "Would you like me to update a chapter with this, or add it as a new section?" Keep all action flags false — only act in the next turn if the user confirms.\n\n' +
        '- CONFIDENCE: Set intentConfidence (0-100) to how confident you are in your intent classification. ' +
        'If below 80 AND both insert and edit seem plausible, set ALL flags to false and ask the user: ' +
        '"Would you like this as a new section, or a modification of the current video?" This should be RARE — most requests are clearly one or the other.\n\n' +
        '- CHAPTER TARGETING: You MUST always set targetSegmentIndex.\n' +
        '  - For EDIT/DELETE: pick the chapter whose content best matches the user\'s request based on the VIDEO CHAPTERS list above.\n' +
        '  - For INSERT: set it to -1.\n' +
        '  - For REORDER: set it to -1.\n' +
        '  - For QUESTION: set it to the index of the chapter the user is asking about (use the currently-viewing chapter if they say "this" or are vague).\n\n' +
        '- For REORDER: set newOrder to the full list of chapter indices in the desired new order. ' +
        'E.g., to move chapter 0 to the end of a 4-chapter video: [1, 2, 3, 0]. Must include ALL indices exactly once.\n\n' +
        '- CITATION FORMAT: Use numbered references [1], [2], [3] etc. in the "content" text to mark cited claims. ' +
        'Each number corresponds to the citation at that index in the "citations" array (1-indexed). ' +
        'NEVER put filenames, page numbers, or parenthetical references in the content text — ONLY use [1], [2] etc.\n' +
        '- Example content: "Football can be modeled as a two-person zero-sum game [1]. The offense chooses to run or pass [2]."\n' +
        '- Each citation in the array must have: claim (what is being cited), sourceExcerpt (VERBATIM quote from the source), ' +
        'location (MUST include the source document name AND page number, e.g. "report.pdf, page 3" or "lecture-notes.pdf, page 12"). ' +
        'The location tags are visible from the source passages above — use them exactly.\n' +
        '- For EDIT requests: write a helpful response like "Sure, I\'ll update this chapter with the new explanation." ' +
        'NEVER mention isEditRequest, isDeleteRequest, JSON fields, or internal mechanics in the content — respond naturally as a helpful assistant.\n' +
        '- For DELETE requests: write a confirming response like "I\'ll remove this chapter for you."\n' +
        '- For INSERT requests: also set insertAfterIndex to the 0-based index of the chapter AFTER which the new chapter ' +
        'should be placed. Choose the best position based on topical flow. ' +
        'Write a confirming response like "I\'ll create a new chapter about X and place it after chapter 3."\n',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          content: { type: Type.STRING },
          isEditRequest: { type: Type.BOOLEAN },
          isDeleteRequest: { type: Type.BOOLEAN },
          isInsertRequest: { type: Type.BOOLEAN },
          isReorderRequest: { type: Type.BOOLEAN },
          insertAfterIndex: { type: Type.NUMBER },
          newOrder: { type: Type.ARRAY, items: { type: Type.NUMBER } },
          intentConfidence: { type: Type.NUMBER },
          targetSegmentIndex: { type: Type.NUMBER },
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
        required: ['content', 'isEditRequest', 'isDeleteRequest', 'isInsertRequest', 'isReorderRequest', 'targetSegmentIndex'],
      },
    },
  });

  const parsed = safeJsonParse<{
    content: string;
    isEditRequest: boolean;
    isDeleteRequest: boolean;
    isInsertRequest: boolean;
    isReorderRequest: boolean;
    insertAfterIndex?: number;
    newOrder?: number[];
    intentConfidence?: number;
    targetSegmentIndex: number;
    citations?: Citation[];
  }>(response.text, '{}');

  if (!parsed.content) throw new Error('AI response missing content. Please try again.');

  return {
    role: 'assistant',
    content: parsed.content,
    citations: parsed.citations,
    isEditRequest: parsed.isEditRequest,
    isDeleteRequest: parsed.isDeleteRequest,
    isInsertRequest: parsed.isInsertRequest,
    isReorderRequest: parsed.isReorderRequest,
    insertAfterIndex: parsed.insertAfterIndex,
    newOrder: parsed.newOrder,
    intentConfidence: parsed.intentConfidence,
    targetSegmentIndex: parsed.targetSegmentIndex,
  };
}

// ── 6. Edit a Segment ──────────────────────────────────────────────────

export async function editSegment(
  apiKey: string,
  segment: Segment,
  sourceText: string,
  instruction: string,
  chatHistory?: ChatMessage[]
): Promise<Segment> {
  const ai = getClient(apiKey);

  const recentChat = (chatHistory ?? []).slice(-10)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents:
      `CURRENT SEGMENT:\n${JSON.stringify({ title: segment.title, narration: segment.narration, keyPoints: segment.keyPoints, imagePrompt: segment.imagePrompt, citations: segment.citations, durationSeconds: segment.durationSeconds }, null, 2)}\n\n` +
      `SOURCE MATERIAL:\n${sourceText}\n\n` +
      (recentChat ? `RECENT CONVERSATION:\n${recentChat}\n\n` : '') +
      `EDIT INSTRUCTION: ${instruction}`,
    config: {
      systemInstruction:
        'You are a video editor. Modify this segment based on the user\'s instruction. ' +
        'Keep the same JSON format. Ensure all claims are grounded in the source material. ' +
        'Pay close attention to the RECENT CONVERSATION for context — if the user refers to ' +
        '"this explanation" or similar, use the content discussed in the conversation. ' +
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

// ── 7. Generate a New Segment ────────────────────────────────────────

export async function generateNewSegment(
  apiKey: string,
  sourceText: string,
  instruction: string,
  afterIndex: number,
  existingSegments: Segment[],
  chatHistory?: ChatMessage[]
): Promise<Segment> {
  const ai = getClient(apiKey);

  const existingContext = existingSegments
    .map((s) => `Chapter ${s.index + 1}: "${s.title}" — ${s.narration}`)
    .join('\n');

  // Include recent chat so the AI understands references like "this explanation"
  const recentChat = (chatHistory ?? []).slice(-10)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`)
    .join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents:
      `EXISTING CHAPTERS:\n${existingContext}\n\n` +
      `SOURCE MATERIAL:\n${sourceText}\n\n` +
      (recentChat ? `RECENT CONVERSATION:\n${recentChat}\n\n` : '') +
      (instruction.includes('REFINEMENT:')
        ? `INSTRUCTION: Create a new chapter. The user's instructions (including any placement preferences) are: ${instruction}`
        : `INSTRUCTION: Create a new chapter to insert after chapter ${afterIndex + 1}. User says: ${instruction}`),
    config: {
      systemInstruction:
        'You are an educational video producer. Create a NEW chapter based on the instruction and source material. ' +
        'The chapter should fit naturally between the existing chapters. ' +
        'Pay close attention to the RECENT CONVERSATION — if the user refers to "this explanation" or similar, ' +
        'use the content from the conversation, not just the currently selected segment. ' +
        'Write narration in an engaging, conversational tone (~25-35 words, 10-12 seconds). ' +
        'Include a vivid imagePrompt for AI image generation. Ground all claims in the source material. ' +
        'IMPORTANT: You MUST set "placementIndex" — the 0-based index of the existing chapter that your new chapter should come AFTER. ' +
        'Choose the position that makes the best narrative sense. For example, if the video has 5 chapters and ' +
        'the new chapter fits best between chapters 3 and 4, set placementIndex to 2 (0-based index of chapter 3). ' +
        'If the user specifies a placement (e.g. "after chapter 4"), respect that.',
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
          placementIndex: { type: Type.NUMBER },
        },
        required: ['title', 'narration', 'keyPoints', 'imagePrompt', 'citations', 'durationSeconds', 'placementIndex'],
      },
    },
  });

  const parsed = safeJsonParse<Omit<Segment, 'id' | 'index' | 'mediaStatus'> & { placementIndex?: number }>(response.text, '{}');

  // Use AI-determined placement if valid, otherwise fall back to requested afterIndex
  const actualAfter = (parsed.placementIndex != null && parsed.placementIndex >= 0 && parsed.placementIndex < existingSegments.length)
    ? parsed.placementIndex
    : afterIndex;

  return {
    ...parsed,
    id: `seg-new-${Date.now()}`,
    index: actualAfter + 1,
    durationSeconds: Math.max(parsed.durationSeconds || 10, 5),
    mediaStatus: 'pending',
  };
}
