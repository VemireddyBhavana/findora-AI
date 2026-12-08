import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import Button from './Button';

export default function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/40 px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-100 text-[#EF4444]">
        <AlertCircle className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[#0F172A]">{title}</h3>
      {message && (
        <p className="mt-1 max-w-md text-xs leading-relaxed text-[#64748B]">
          {message}
        </p>
      )}
      {onRetry && (
        <Button variant="outline" size="sm" icon={RefreshCw} onClick={onRetry} className="mt-4">
          Try Again
        </Button>
      )}
    </div>
  );
}
