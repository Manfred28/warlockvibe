const AVATAR_STORAGE_KEY = 'warlock-caldera-custom-avatar-v1';

export const MAX_AVATAR_GIF_BYTES = 512 * 1024; // 512 KB max for animated GIFs
export const MAX_AVATAR_STATIC_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB raw upload (auto-compressed to <= 128px)
export const MAX_AVATAR_DATA_URL_LENGTH = 760_000; // Safe base64 ceiling for localStorage & chunked P2P sync

const ALLOWED_DATA_URL_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;

export function isValidAvatarDataUrl(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.length > 32 &&
    val.length <= MAX_AVATAR_DATA_URL_LENGTH &&
    ALLOWED_DATA_URL_RE.test(val)
  );
}

export function loadSavedAvatar(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AVATAR_STORAGE_KEY);
    return isValidAvatarDataUrl(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveCustomAvatar(dataUrl: string | null): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (!dataUrl) {
      window.localStorage.removeItem(AVATAR_STORAGE_KEY);
      return true;
    }
    if (!isValidAvatarDataUrl(dataUrl)) return false;
    window.localStorage.setItem(AVATAR_STORAGE_KEY, dataUrl);
    return true;
  } catch {
    return false;
  }
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Failed to read image file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function compressStaticImage(dataUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas unavailable.'));
        return;
      }
      // Cover-fit center crop so any aspect ratio fits cleanly inside the circular warlock token
      const scale = Math.max(size / Math.max(1, img.naturalWidth), size / Math.max(1, img.naturalHeight));
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const dx = (size - drawW) * 0.5;
      const dy = (size - drawH) * 0.5;
      ctx.clearRect(0, 0, size, size);
      ctx.drawImage(img, dx, dy, drawW, drawH);

      // Prefer WebP for compact size (preserves transparency); fallback to PNG
      let out = canvas.toDataURL('image/webp', 0.86);
      if (!out.startsWith('data:image/webp')) {
        out = canvas.toDataURL('image/png');
      }
      resolve(out);
    };
    img.onerror = () => reject(new Error('Could not decode image file.'));
    img.src = dataUrl;
  });
}

export async function processAvatarFile(
  file: File
): Promise<{ dataUrl: string } | { error: string }> {
  const mime = file.type.toLowerCase();
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(mime)) {
    return { error: 'Please choose a PNG, JPG, WebP, or GIF file.' };
  }

  if (mime === 'image/gif') {
    if (file.size > MAX_AVATAR_GIF_BYTES) {
      return {
        error: `GIF is too large (${Math.round(file.size / 1024)} KB). Max GIF size is 512 KB.`,
      };
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (!isValidAvatarDataUrl(dataUrl)) {
        return { error: 'Invalid GIF data.' };
      }
      return { dataUrl };
    } catch {
      return { error: 'Could not read GIF file.' };
    }
  }

  if (file.size > MAX_AVATAR_STATIC_UPLOAD_BYTES) {
    return { error: 'Image file must be under 5 MB.' };
  }

  try {
    const raw = await readFileAsDataUrl(file);
    const compressed = await compressStaticImage(raw);
    if (!isValidAvatarDataUrl(compressed)) {
      return { error: 'Compressed image exceeded size limit.' };
    }
    return { dataUrl: compressed };
  } catch {
    return { error: 'Could not process image file.' };
  }
}

interface DecodedGifFrame {
  canvas: HTMLCanvasElement;
  durationMs: number;
}

interface AvatarEntry {
  img: HTMLImageElement;
  loaded: boolean;
  gifFrames: DecodedGifFrame[] | null;
  totalDurationMs: number;
}

/**
 * Decodes static images and animated GIF frames into canvas-ready bitmaps so
 * custom GIF characters animate smoothly inside the 60fps HTML5 canvas renderer.
 */
export class AvatarSpriteCache {
  private entries = new Map<string, AvatarEntry>();

  public getDrawable(
    dataUrl: string | undefined,
    timeMs: number
  ): { source: CanvasImageSource; width: number; height: number } | null {
    if (!isValidAvatarDataUrl(dataUrl)) return null;

    let entry = this.entries.get(dataUrl);
    if (!entry) {
      const img = new Image();
      entry = {
        img,
        loaded: false,
        gifFrames: null,
        totalDurationMs: 0,
      };
      const targetEntry = entry;
      img.onload = () => {
        targetEntry.loaded = true;
      };
      img.src = dataUrl;
      this.entries.set(dataUrl, entry);

      // Keep cache bounded
      if (this.entries.size > 16) {
        const firstKey = this.entries.keys().next().value;
        if (firstKey) this.entries.delete(firstKey);
      }

      if (dataUrl.startsWith('data:image/gif;base64,')) {
        void this.decodeGifFrames(dataUrl, targetEntry);
      }
    }

    if (entry.gifFrames && entry.gifFrames.length > 0 && entry.totalDurationMs > 0) {
      let t = ((timeMs % entry.totalDurationMs) + entry.totalDurationMs) % entry.totalDurationMs;
      for (const frame of entry.gifFrames) {
        if (t < frame.durationMs) {
          return {
            source: frame.canvas,
            width: frame.canvas.width,
            height: frame.canvas.height,
          };
        }
        t -= frame.durationMs;
      }
      const last = entry.gifFrames[entry.gifFrames.length - 1];
      return { source: last.canvas, width: last.canvas.width, height: last.canvas.height };
    }

    if (entry.loaded && entry.img.naturalWidth > 0 && entry.img.naturalHeight > 0) {
      return {
        source: entry.img,
        width: entry.img.naturalWidth,
        height: entry.img.naturalHeight,
      };
    }

    return null;
  }

  private async decodeGifFrames(dataUrl: string, entry: AvatarEntry): Promise<void> {
    const win = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : null;
    const ImageDecoderCtor = win?.ImageDecoder as
      | (new (init: { data: Uint8Array; type: string }) => {
          tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
          decode: (opts: { frameIndex: number }) => Promise<{
            image: {
              displayWidth: number;
              displayHeight: number;
              duration?: number;
              close: () => void;
            };
          }>;
          close: () => void;
        })
      | undefined;

    if (!ImageDecoderCtor) return;

    try {
      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }

      const decoder = new ImageDecoderCtor({ data: bytes, type: 'image/gif' });
      await decoder.tracks.ready;
      const frameCount = Math.min(120, decoder.tracks.selectedTrack?.frameCount ?? 0);
      if (frameCount <= 1) {
        decoder.close();
        return;
      }

      const frames: DecodedGifFrame[] = [];
      let totalMs = 0;
      for (let i = 0; i < frameCount; i++) {
        const result = await decoder.decode({ frameIndex: i });
        const frame = result.image;
        const size = 96;
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const ctx = c.getContext('2d');
        if (ctx) {
          const fw = Math.max(1, frame.displayWidth);
          const fh = Math.max(1, frame.displayHeight);
          const scale = Math.max(size / fw, size / fh);
          const dw = fw * scale;
          const dh = fh * scale;
          ctx.drawImage(frame as unknown as CanvasImageSource, (size - dw) * 0.5, (size - dh) * 0.5, dw, dh);
        }
        // VideoFrame duration is in microseconds; default to 100ms if missing/zero
        const durMs = Math.max(20, Math.round((frame.duration ?? 100_000) / 1000));
        frame.close();
        frames.push({ canvas: c, durationMs: durMs });
        totalMs += durMs;
      }
      decoder.close();

      if (frames.length > 1 && totalMs > 0) {
        entry.gifFrames = frames;
        entry.totalDurationMs = totalMs;
      }
    } catch {
      // Fallback to static img element if ImageDecoder fails on malformed GIF
    }
  }
}

export const avatarSpriteCache = new AvatarSpriteCache();
