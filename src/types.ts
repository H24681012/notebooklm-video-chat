export interface Citation {
  claim: string;
  sourceExcerpt: string;
  location: string;
}

export interface Segment {
  id: string;
  index: number;
  title: string;
  narration: string;
  keyPoints: string[];
  citations: Citation[];
  durationSeconds: number;
  imagePrompt: string;
  // Generated media
  imageUrl?: string;
  audioUrl?: string;
  mediaStatus: 'pending' | 'generating' | 'ready' | 'failed';
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  isEditRequest?: boolean;
  isDeleteRequest?: boolean;
  isInsertRequest?: boolean;
  isReorderRequest?: boolean;
  insertAfterIndex?: number;
  newOrder?: number[];
  intentConfidence?: number;
  targetSegmentIndex?: number;
}

export interface SourceFile {
  name: string;
  mimeType: string;
  base64: string;
  sizeBytes: number;
}

export interface SourceChunk {
  id: string;
  docName: string;
  pageNum?: number;
  text: string;
  embedding?: number[];
}

export interface SegmentEdit {
  originalSegment: Segment;
  editedSegment: Segment;
  instruction: string;
  status: 'pending' | 'reviewing' | 'accepted' | 'comparing' | 'rejected';
  type: 'edit' | 'insert';
  insertAfterIndex?: number;
  refinementCount?: number;
}
