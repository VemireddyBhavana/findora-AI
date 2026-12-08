import React from 'react';
import { Calendar, Eye, MapPin, Package } from 'lucide-react';
import Badge from './Badge';
import Button from './Button';
import { resolveMediaUrl } from '../services/api';

export default function ItemCard({ item, view = 'grid', onViewDetails }) {
  const isLost = item.type === 'lost';
  const typeBadge = isLost ? 'warning' : 'success';
  const title = item.item_name || item.name;
  const location = item.location || item.last_seen_location || item.found_location;
  const date = item.event_date || item.date_lost || item.date_found || item.date;
  const time = item.event_time || item.time_lost || item.time_found || item.time;
  const imageSrc = resolveMediaUrl(item.image_url || item.imageUrl);
  const displayId = item.report_key || `#${item.id}`;

  if (view === 'list') {
    return (
      <div className="flex flex-col gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm transition hover:shadow-md sm:flex-row sm:items-center">
        <div className="flex h-20 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-[#64748B] sm:w-24">
          {imageSrc ? (
            <img
              src={imageSrc}
              alt={title}
              className="h-full w-full rounded-xl object-cover"
            />
          ) : (
            <Package className="h-7 w-7 text-slate-400" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={typeBadge}>{isLost ? 'Lost' : 'Found'}</Badge>
            <Badge variant="neutral">{item.category}</Badge>
            <Badge variant="primary">{item.status}</Badge>
          </div>
          <h3 className="mt-1.5 truncate text-base font-semibold text-[#0F172A]">
            {title}
          </h3>
          <p className="mt-1 line-clamp-2 text-xs text-[#64748B]">{item.description}</p>
          <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#6D28D9]" />
              {location}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-[#4F46E5]" />
              {date}
            </span>
          </div>
        </div>

        <div className="shrink-0">
          <Button
            variant="outline"
            size="sm"
            icon={Eye}
            onClick={() => onViewDetails?.(item)}
          >
            View Details
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm transition hover:shadow-md">
      <div className="relative flex h-40 items-center justify-center bg-slate-100">
        {imageSrc ? (
          <img
            src={imageSrc}
            alt={title}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center text-slate-400">
            <Package className="h-9 w-9" />
            <span className="mt-1 text-[11px] font-medium">No image uploaded</span>
          </div>
        )}
        <div className="absolute top-3 left-3 flex gap-1.5">
          <Badge variant={typeBadge}>{isLost ? 'Lost' : 'Found'}</Badge>
          <Badge variant="neutral">{item.category}</Badge>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-[#6D28D9]">
            {item.status}
          </span>
          <span className="text-[11px] text-[#64748B]">{displayId}</span>
        </div>
        <h3 className="mt-1.5 text-base font-semibold text-[#0F172A]">{title}</h3>
        <p className="mt-1.5 line-clamp-2 flex-1 text-xs leading-relaxed text-[#64748B]">
          {item.description}
        </p>

        <div className="mt-4 space-y-1.5 border-t border-[#E2E8F0] pt-3 text-xs text-[#64748B]">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
            <span className="truncate">{location}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />
            <span>
              {date} {time ? `• ${time}` : ''}
            </span>
          </div>
        </div>

        <Button
          variant="outline"
          size="sm"
          icon={Eye}
          onClick={() => onViewDetails?.(item)}
          className="mt-4 w-full"
        >
          View Details
        </Button>
      </div>
    </div>
  );
}
