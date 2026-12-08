import React, { useId } from 'react';

export default function Textarea({
  label,
  id,
  error,
  helperText,
  required = false,
  rows = 4,
  className = '',
  ...props
}) {
  const autoId = useId();
  const textareaId = id || props.name || autoId;
  const errorId = `${textareaId}-error`;
  const helperId = `${textareaId}-helper`;
  const describedBy = error ? errorId : helperText ? helperId : undefined;

  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={textareaId}
          className="mb-1.5 block text-sm font-medium text-[#0F172A]"
        >
          {label}
          {required && <span className="ml-1 text-[#EF4444]" aria-hidden="true">*</span>}
        </label>
      )}
      <textarea
        id={textareaId}
        rows={rows}
        required={required}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-[#0F172A] placeholder:text-slate-500 transition-colors focus:outline-none focus:ring-2 ${
          error
            ? 'border-[#EF4444] focus:border-[#EF4444] focus:ring-red-200'
            : 'border-[#E2E8F0] focus:border-[#6D28D9] focus:ring-[#8B5CF6]/20'
        }`}
        {...props}
      />
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-[#B91C1C]">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p id={helperId} className="mt-1.5 text-xs text-[#64748B]">
          {helperText}
        </p>
      )}
    </div>
  );
}
