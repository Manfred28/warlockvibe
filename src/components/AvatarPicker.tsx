import React, { useRef, useState } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import { processAvatarFile } from '../game/avatar';

interface AvatarPickerProps {
  avatarUrl: string | null;
  outlineColor: string;
  accentColor?: string;
  onChangeAvatar: (nextUrl: string | null) => void;
  compact?: boolean;
}

export const AvatarPicker: React.FC<AvatarPickerProps> = ({
  avatarUrl,
  outlineColor,
  accentColor = '#fca5a5',
  onChangeAvatar,
  compact = false,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setBusy(true);
    setError(null);
    const result = await processAvatarFile(file);
    setBusy(false);

    if ('error' in result) {
      setError(result.error);
      return;
    }
    onChangeAvatar(result.dataUrl);
  };

  const sizeClass = compact ? 'w-11 h-11' : 'w-14 h-14';

  return (
    <div className="bg-[#0d0a10] border border-[#2d2321] rounded-md p-2.5">
      <div className="flex items-center gap-3">
        {/* Live Character Token Preview (matches in-game colored outline + warlock staff) */}
        <div className="relative shrink-0 pr-2">
          <div
            className={`${sizeClass} rounded-full overflow-hidden relative flex items-center justify-center ring-2 ring-[#0b080d]`}
            style={{
              border: `3px solid ${outlineColor}`,
              backgroundColor: avatarUrl ? '#141017' : outlineColor,
            }}
          >
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt="Custom character model preview"
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="relative w-full h-full flex items-center justify-center">
                <div
                  className="absolute inset-1 rounded-full opacity-60"
                  style={{ border: `1.5px solid ${accentColor}` }}
                />
                <div className="w-[62%] h-[62%] rounded-full bg-[#151019] translate-x-[2px] flex items-center justify-end pr-1.5 gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-200" />
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-200" />
                </div>
              </div>
            )}
          </div>
          {/* Mini warlock staff tip preview */}
          <div className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 flex items-center">
            <span className="w-3 h-[3px] bg-amber-900 rounded-full" />
            <span className="w-2 h-2 rounded-full bg-orange-400 border border-amber-100 -ml-0.5" />
          </div>
        </div>

        {/* Upload / Reset Controls */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#e6dbd0] truncate">
              {avatarUrl ? 'Custom Model' : 'Default Warlock'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={busy}
                onClick={() => inputRef.current?.click()}
                className="px-2 py-1 text-[11px] font-semibold bg-[#1c1620] hover:bg-[#2a202c] border border-[#3e2f2c] text-amber-200 rounded flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3 h-3" />
                <span>{busy ? 'Loading...' : avatarUrl ? 'Change' : 'Upload'}</span>
              </button>
              {avatarUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    onChangeAvatar(null);
                  }}
                  title="Reset to default Warlock"
                  aria-label="Reset to default Warlock"
                  className="p-1 text-[#9e9186] hover:text-red-300 bg-[#151018] border border-[#2d2321] rounded cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          <p className="mt-1 text-[10px] text-[#8f8278] leading-snug">
            PNG/JPG/WebP or GIF (max 512 KB) · Saved locally · Always outlined in your color
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {error && (
        <div className="mt-2 text-[11px] text-red-400 font-medium leading-snug">{error}</div>
      )}
    </div>
  );
};
