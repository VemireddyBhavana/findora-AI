import React from 'react';
import { ChevronDown } from 'lucide-react';

export default function Select({
  label,
  id,
  options = [],
  placeholder = 'Select an option',
  error,
  helperText,
  required = false,
  className = '',
  ...props
}) {
  const selectId = id || props.name;

  return (
    <div className={className}>
      {label && (
        <label
          htmlFor={selectId}
          className="mb-1.5 block text-sm font-medium text-[#0F172A]"
        >
          {label}
          {required && <span className="ml-1 text-[#EF4444]">*</span>}
        </label>
      )}
      <div className="relative">
        <select
          id={selectId}
          className={`w-full appearance-none rounded-xl border bg-white py-2.5 pr-10 pl-3.5 text-sm text-[#0F172A] transition-colors focus:outline-none focus:ring-2 ${
            error
              ? 'border-[#EF4444] focus:border-[#EF4444] focus:ring-red-200'
              : 'border-[#E2E8F0] focus:border-[#6D28D9] focus:ring-[#8B5CF6]/20'
          }`}
          {...props}
        >
          <option value="">{placeholder}</option>
          {options.map((opt) => {
            const value = typeof opt === 'string' ? opt : opt.value;
            const text = typeof opt === 'string' ? opt : opt.label;
            return (
              <option key={value} value={value}>
                {text}
              </option>
            );
          })}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
      </div>
      {error && <p className="mt-1.5 text-xs font-medium text-[#EF4444]">{error}</p>}
      {!error && helperText && (
        <p className="mt-1.5 text-xs text-[#64748B]">{helperText}</p>
      )}
    </div>
  );
}
