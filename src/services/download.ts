import type { Segment } from '../types';

/**
 * Render all segments into a single .webm video using Canvas + MediaRecorder.
 * Each segment's image is drawn on a canvas while its audio plays into the mix.
 */
export async function downloadVideo(
  segments: Segment[],
  onProgress?: (msg: string) => void,
): Promise<void> {
  const WIDTH = 1280;
  const HEIGHT = 720;

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;

  const audioCtx = new AudioContext();

  try {
    // ── 1. Preload all images BEFORE recording starts ──────────────
    const images: (HTMLImageElement | null)[] = [];
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      onProgress?.(`Loading image ${i + 1}/${segments.length}...`);
      if (seg.imageUrl) {
        const img = new Image();
        // Only set crossOrigin for http(s) URLs — data: and blob: URLs are
        // same-origin and setting this attribute can taint the canvas, which
        // causes captureStream() to produce empty video frames.
        if (seg.imageUrl.startsWith('http')) {
          img.crossOrigin = 'anonymous';
        }
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = seg.imageUrl!;
        });
        images.push(img);
      } else {
        images.push(null);
      }
    }

    // ── 2. Decode all audio up front ───────────────────────────────
    const audioBuffers: (AudioBuffer | null)[] = [];
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      onProgress?.(`Preparing audio ${i + 1}/${segments.length}...`);
      if (seg.audioUrl) {
        const resp = await fetch(seg.audioUrl);
        const arrayBuf = await resp.arrayBuffer();
        const decoded = await audioCtx.decodeAudioData(arrayBuf);
        audioBuffers.push(decoded);
      } else {
        audioBuffers.push(null);
      }
    }

    // ── 3. Set up MediaRecorder ────────────────────────────────────
    const dest = audioCtx.createMediaStreamDestination();
    const canvasStream = canvas.captureStream(5);
    const combined = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...dest.stream.getAudioTracks(),
    ]);

    // Pick a supported codec
    const mimeType = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ].find((m) => MediaRecorder.isTypeSupported(m)) ?? 'video/webm';

    const recorder = new MediaRecorder(combined, {
      mimeType,
      videoBitsPerSecond: 2_500_000,
    });

    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };

    const done = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: 'video/webm' }));
      };
    });

    // ── 4. Draw first frame, THEN start recording ──────────────────
    drawSegmentFrame(ctx, WIDTH, HEIGHT, segments[0], images[0]);
    recorder.start();

    // ── 5. Render each segment sequentially ────────────────────────
    for (let i = 0; i < segments.length; i++) {
      const seg = segments[i];
      const audioBuf = audioBuffers[i];

      onProgress?.(`Rendering chapter ${i + 1}/${segments.length}: "${seg.title}"`);

      const duration = audioBuf ? audioBuf.duration : seg.durationSeconds;

      if (audioBuf) {
        const source = audioCtx.createBufferSource();
        source.buffer = audioBuf;
        source.connect(dest);
        source.start();
      }

      // Continuously repaint canvas so MediaRecorder captures video frames
      const start = performance.now();
      await new Promise<void>((resolve) => {
        function tick() {
          drawSegmentFrame(ctx, WIDTH, HEIGHT, seg, images[i]);
          if (performance.now() - start < duration * 1000) {
            requestAnimationFrame(tick);
          } else {
            resolve(undefined);
          }
        }
        tick();
      });
    }

    recorder.stop();
    const blob = await done;

    // Trigger download
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'video.webm';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } finally {
    await audioCtx.close();
  }
}

/** Draw a single segment frame: cover-fit image + subtitle bar. */
function drawSegmentFrame(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  seg: Segment,
  img: HTMLImageElement | null,
) {
  // Background
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);

  // Cover-fit image
  if (img && img.naturalWidth > 0) {
    const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
    const sw = img.naturalWidth * scale;
    const sh = img.naturalHeight * scale;
    ctx.drawImage(img, (W - sw) / 2, (H - sh) / 2, sw, sh);
  }

  // Subtitle overlay — dynamically sized to fit text
  ctx.font = '20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxTextW = W - 80;
  const words = seg.narration.split(' ');
  const lines: string[] = [];
  let currentLine = '';
  for (const w of words) {
    const test = currentLine ? `${currentLine} ${w}` : w;
    if (ctx.measureText(test).width > maxTextW) {
      lines.push(currentLine);
      currentLine = w;
    } else {
      currentLine = test;
    }
  }
  if (currentLine) lines.push(currentLine);

  const lineHeight = 24;
  const padding = 16;
  const barH = lines.length * lineHeight + padding * 2;

  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(0, H - barH, W, barH);
  ctx.fillStyle = '#fff';

  const textStartY = H - barH + padding + lineHeight / 2;
  lines.forEach((line, i) => {
    ctx.fillText(line, W / 2, textStartY + i * lineHeight);
  });
}
