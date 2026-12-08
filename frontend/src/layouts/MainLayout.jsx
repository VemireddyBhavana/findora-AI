import React from 'react';
import { Sparkles } from 'lucide-react';

export default function MainLayout({ children }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-indigo-50/30 to-violet-50/40 text-slate-900">
      <header className="border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900">
                Findora AI
              </span>
              <span className="ml-2 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                v1.0.0
              </span>
            </div>
          </div>

          <span className="text-xs font-medium text-slate-500">
            Phase 1 Foundation
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-12">{children}</main>
    </div>
  );
}
