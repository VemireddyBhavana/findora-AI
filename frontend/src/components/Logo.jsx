import React from 'react';
import { Link } from 'react-router-dom';

export default function Logo({
  to = '/',
  collapsed = false,
  showTagline = false,
  size = 'md',
}) {
  const iconSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';

  return (
    <Link
      to={to}
      className="inline-flex items-center gap-2.5 focus:outline-none"
      aria-label="Findora AI Home"
    >
      <div
        className={`flex ${iconSize} shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#6D28D9] to-[#4F46E5] shadow-sm`}
      >
        <svg
          viewBox="0 0 36 36"
          className="h-5 w-5"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Location pin + magnifying glass + AI sparkle */}
          <path
            d="M16 5C10.477 5 6 9.477 6 15C6 20.523 10.477 25 16 25C18.37 25 20.547 24.175 22.263 22.797L28.732 29.268C29.318 29.854 30.268 29.854 30.854 29.268C31.439 28.682 31.439 27.732 30.854 27.146L24.383 20.676C25.409 19.037 26 17.088 26 15C26 9.477 21.523 5 16 5Z"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M16 10.5L17.1 13.4L20 14.5L17.1 15.6L16 18.5L14.9 15.6L12 14.5L14.9 13.4L16 10.5Z"
            fill="#EDE9FE"
          />
        </svg>
      </div>

      {!collapsed && (
        <div className="flex flex-col">
          <span className="text-base font-bold leading-none tracking-tight text-[#0F172A]">
            Findora <span className="text-[#6D28D9]">AI</span>
          </span>
          {showTagline && (
            <span className="mt-1 text-[11px] font-medium text-[#64748B]">
              You lose it. AI finds it.
            </span>
          )}
        </div>
      )}
    </Link>
  );
}
