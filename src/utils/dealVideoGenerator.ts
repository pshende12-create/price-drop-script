import type { AutoBlogPost } from '../types/market';
import { formatINR } from './pricing';

/**
 * Renders a 100% copyright-free 1280x720 HD animated promo video reel (.webm)
 * directly in the browser using HTML5 Canvas + MediaRecorder for any blog post.
 */
export async function generateCopyrightFreeDealVideo(
  post: AutoBlogPost,
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; objectUrl: string; filename: string }> {
  if (typeof window === 'undefined' || typeof MediaRecorder === 'undefined') {
    throw new Error('Browser video recording is not supported on this device.');
  }

  const width = 1280;
  const height = 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas video renderer.');
  }

  // Preload the copyright-free studio hero image
  const heroImg = await new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = post.imagePath;
  });

  const stream = canvas.captureStream(30);
  const mimeCandidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const selectedMime =
    mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const recorder = new MediaRecorder(stream, {
    mimeType: selectedMime,
    videoBitsPerSecond: 2_800_000,
  });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: selectedMime }));
    };
    recorder.onerror = () => reject(new Error('Video recording failed.'));
  });

  const topDeal = post.featuredDeals[0];
  const durationMs = 4800;
  const startTime = performance.now();

  recorder.start(100);

  const drawWrappedText = (
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number,
    maxLines: number
  ) => {
    const words = text.split(/\s+/);
    let line = '';
    let lineCount = 0;
    for (let i = 0; i < words.length; i++) {
      const testLine = line ? `${line} ${words[i]}` : words[i];
      if (ctx.measureText(testLine).width > maxWidth && line) {
        lineCount++;
        if (lineCount >= maxLines) {
          ctx.fillText(`${line.slice(0, -1)}…`, x, y + (lineCount - 1) * lineHeight);
          return;
        }
        ctx.fillText(line, x, y + (lineCount - 1) * lineHeight);
        line = words[i];
      } else {
        line = testLine;
      }
    }
    if (line && lineCount < maxLines) {
      ctx.fillText(line, x, y + lineCount * lineHeight);
    }
  };

  await new Promise<void>((resolve) => {
    const renderFrame = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      if (onProgress) onProgress(Math.round(t * 100));

      // Background studio slate
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, width, height);

      // Animated Ken Burns zoom on the copyright-free hero image
      if (heroImg) {
        const scale = 1.02 + t * 0.08;
        const drawW = width * scale;
        const drawH = height * scale;
        const offsetX = (width - drawW) / 2;
        const offsetY = (height - drawH) / 2;
        ctx.save();
        ctx.globalAlpha = 0.52;
        ctx.drawImage(heroImg, offsetX, offsetY, drawW, drawH);
        ctx.restore();
      }

      // Clean dark gradient scrim for crisp editorial legibility
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, 'rgba(15, 23, 42, 0.92)');
      grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.72)');
      grad.addColorStop(1, 'rgba(234, 88, 12, 0.38)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      // Top burnt-orange accent bar
      ctx.fillStyle = '#EA580C';
      ctx.fillRect(0, 0, width * Math.min(1, t * 1.4), 10);

      // Brand + Slot Label
      ctx.fillStyle = '#FDBA74';
      ctx.font = '700 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        `ORANGEDROP INDIA  •  ${post.slotLabelIst}  •  NO COPYRIGHT REEL`,
        72,
        88
      );

      // Animated Hook Banner
      const slideX = Math.max(0, (1 - Math.min(1, t * 4)) * -60);
      ctx.fillStyle = '#EA580C';
      ctx.fillRect(72 + slideX, 118, 520, 56);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 28px system-ui, -apple-system, sans-serif';
      ctx.fillText(post.videoHookTitle.slice(0, 34), 94 + slideX, 155);

      // Main Post Headline
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 46px system-ui, -apple-system, sans-serif';
      drawWrappedText(post.title, 72, 240, 1100, 58, 2);

      // Featured Deal Price Card
      if (topDeal) {
        const cardY = 395;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.fillRect(72, cardY, 1136, 200);

        ctx.fillStyle = '#15803D';
        ctx.fillRect(72, cardY, 14, 200);

        ctx.fillStyle = '#EA580C';
        ctx.font = '700 20px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          `${topDeal.platformName.toUpperCase()}  •  VERIFIED EXACT PRICE`,
          112,
          cardY + 42
        );

        ctx.fillStyle = '#0F172A';
        ctx.font = '700 32px system-ui, -apple-system, sans-serif';
        drawWrappedText(topDeal.title, 112, cardY + 86, 760, 40, 1);

        // Price Drop Reveal
        ctx.fillStyle = '#15803D';
        ctx.font = '800 54px monospace';
        ctx.fillText(formatINR(topDeal.effectivePrice), 112, cardY + 158);

        const priceW = ctx.measureText(formatINR(topDeal.effectivePrice)).width;
        ctx.fillStyle = '#64748B';
        ctx.font = '600 28px monospace';
        const mrpText = `MRP ${formatINR(topDeal.mrp)}`;
        ctx.fillText(mrpText, 134 + priceW, cardY + 152);

        // Right-side Discount Burst Box
        ctx.fillStyle = '#15803D';
        ctx.fillRect(915, cardY + 26, 265, 148);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 58px monospace';
        ctx.fillText(`-${topDeal.discountPercent}%`, 948, cardY + 104);
        ctx.font = '700 20px system-ui, -apple-system, sans-serif';
        ctx.fillText(
          topDeal.couponCode ? `CODE: ${topDeal.couponCode}` : 'VERIFIED DROP',
          948,
          cardY + 146
        );
      }

      // Footer Call to Action
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 22px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        'Check Full Post, Working Coupons & Direct Buy Links in Blog Description',
        72,
        662
      );

      if (elapsed < durationMs) {
        requestAnimationFrame(renderFrame);
      } else {
        recorder.stop();
        resolve();
      }
    };

    requestAnimationFrame(renderFrame);
  });

  const blob = await recordingDone;
  stream.getTracks().forEach((tr) => tr.stop());
  const objectUrl = URL.createObjectURL(blob);
  const filename = `${post.slug.slice(0, 42)}-deal-reel.webm`;
  return { blob, objectUrl, filename };
}
