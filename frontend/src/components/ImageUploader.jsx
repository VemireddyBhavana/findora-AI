import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, RefreshCw, Trash2, UploadCloud } from 'lucide-react';
import { validateImageFile } from '../utils/validation';

export default function ImageUploader({
  label = 'Item Image',
  optional = false,
  file,
  onChange,
  helperText = 'Accepted: JPG, JPEG, PNG, WEBP up to 5 MB.',
}) {
  const inputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleFile = (selected) => {
    if (!selected) return;
    const validationError = validateImageFile(selected);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError(null);
    onChange?.(selected);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleRemove = () => {
    setError(null);
    if (inputRef.current) inputRef.current.value = '';
    onChange?.(null);
  };

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="text-sm font-medium text-[#0F172A]">
          {label}
          {optional && (
            <span className="ml-1.5 text-xs font-normal text-[#64748B]">(Optional)</span>
          )}
        </label>
        {file && (
          <span className="text-xs text-[#64748B]">
            {(file.size / (1024 * 1024)).toFixed(2)} MB
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={(e) => handleFile(e.target.files?.[0])}
        className="hidden"
      />

      {!previewUrl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors ${
            dragActive
              ? 'border-[#6D28D9] bg-violet-50/70'
              : 'border-[#E2E8F0] bg-slate-50/60 hover:border-[#8B5CF6] hover:bg-violet-50/30'
          }`}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-[#6D28D9]">
            <UploadCloud className="h-5 w-5" />
          </div>
          <p className="mt-3 text-sm font-semibold text-[#0F172A]">
            Drag and drop an image here, or{' '}
            <span className="text-[#6D28D9] underline">browse</span>
          </p>
          <p className="mt-1 text-xs text-[#64748B]">{helperText}</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
          <div className="relative flex h-52 items-center justify-center bg-slate-100">
            <img
              src={previewUrl}
              alt="Uploaded item preview"
              className="max-h-full max-w-full object-contain"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <ImagePlus className="h-4 w-4 shrink-0 text-[#6D28D9]" />
              <span className="truncate text-xs font-medium text-[#0F172A]">
                {file?.name}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs font-medium text-[#0F172A] hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Replace
              </button>
              <button
                type="button"
                onClick={handleRemove}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-[#EF4444] hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {error && <p className="mt-1.5 text-xs font-medium text-[#EF4444]">{error}</p>}
    </div>
  );
}
