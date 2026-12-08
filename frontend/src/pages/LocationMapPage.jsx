import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, Marker, Popup, TileLayer } from 'react-leaflet';
import { Compass, MapPin, RefreshCw } from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import LoadingSpinner from '../components/LoadingSpinner';
import { ITEM_CATEGORIES } from '../utils';
import { reportService } from '../services/reportService';
import { extractApiError } from '../services/api';

function markerIcon(type) {
  const color = type === 'lost' ? '#F59E0B' : '#16A34A';
  return L.divIcon({
    className: 'findora-map-marker',
    html: `<div style="width:20px;height:20px;border-radius:9999px;background:${color};border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(15,23,42,0.35);"></div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
  });
}

export default function LocationMapPage() {
  const [items, setItems] = useState([]);
  const [typeFilter, setTypeFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = { item_type: typeFilter, page: 1, page_size: 50 };
      if (categoryFilter) params.category = categoryFilter;
      const res = await reportService.listPublicItems(params);
      setItems(Array.isArray(res?.items) ? res.items : []);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load public report locations.'));
    } finally {
      setLoading(false);
    }
  }, [typeFilter, categoryFilter]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const pinnedItems = useMemo(
    () =>
      items.filter(
        (i) =>
          i.latitude !== null &&
          i.latitude !== undefined &&
          i.longitude !== null &&
          i.longitude !== undefined
      ),
    [items]
  );

  const textOnlyItems = useMemo(
    () =>
      items.filter(
        (i) =>
          i.latitude === null ||
          i.latitude === undefined ||
          i.longitude === null ||
          i.longitude === undefined
      ),
    [items]
  );

  const mapCenter = pinnedItems.length
    ? [pinnedItems[0].latitude, pinnedItems[0].longitude]
    : [17.385, 78.4867];

  return (
    <div className="space-y-6">
      <Card
        title="Lost & Found Location Map"
        subtitle="Real public reports (lost vs found markers with privacy-rounded coordinates)"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter report type"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A]"
            >
              <option value="all">All Types</option>
              <option value="lost">Lost Only</option>
              <option value="found">Found Only</option>
            </select>
            <select
              aria-label="Filter category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A]"
            >
              <option value="">All Categories</option>
              {ITEM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadReports}>
              Refresh
            </Button>
          </div>
        }
      >
        <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-[#F59E0B]" /> Lost ({pinnedItems.filter((i) => i.type === 'lost').length} pinned)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full bg-[#16A34A]" /> Found ({pinnedItems.filter((i) => i.type === 'found').length} pinned)
          </span>
          <span>Text-only locations: {textOnlyItems.length} (never fabricated on map)</span>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading map reports..." />
        ) : error ? (
          <ErrorState title="Map Data Error" message={error} onRetry={loadReports} />
        ) : (
          <div className="h-[420px] overflow-hidden rounded-2xl border border-[#E2E8F0]">
            <MapContainer
              center={mapCenter}
              zoom={pinnedItems.length ? 13 : 11}
              style={{ height: '100%', width: '100%' }}
            >
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {pinnedItems.map((item) => (
                <Marker
                  key={item.report_key}
                  position={[item.latitude, item.longitude]}
                  icon={markerIcon(item.type)}
                >
                  <Popup>
                    <div className="space-y-1 text-xs">
                      <p className="font-bold text-[#0F172A]">
                        {item.report_key}: {item.item_name}
                      </p>
                      <p className="text-[#64748B]">
                        {item.type.toUpperCase()} • {item.category}
                      </p>
                      <p className="text-[#0F172A]">{item.location}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {item.event_date} • Status: {item.status}
                      </p>
                      <Link
                        to={`/app/explore?q=${encodeURIComponent(item.item_name)}`}
                        className="inline-block font-semibold text-[#6D28D9] underline"
                      >
                        View in Explore →
                      </Link>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>
        )}
      </Card>

      <Card
        title="Reports with Textual Locations (No Map Pin)"
        subtitle="Displayed honestly without inventing map coordinates"
      >
        {textOnlyItems.length === 0 ? (
          <EmptyState
            icon={Compass}
            title="All Matching Reports Are Pinned or Empty"
            description="Reports without latitude/longitude coordinates appear here automatically."
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {textOnlyItems.map((item) => (
              <div
                key={item.report_key}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={item.type === 'lost' ? 'warning' : 'success'}>
                      {item.report_key}
                    </Badge>
                    <span className="text-[11px] text-[#64748B]">{item.category}</span>
                  </div>
                  <p className="mt-2 font-semibold text-[#0F172A]">{item.item_name}</p>
                  <p className="mt-1 flex items-center gap-1 text-[#64748B]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#6D28D9]" />
                    {item.location}
                  </p>
                </div>
                <Link
                  to={`/app/explore?q=${encodeURIComponent(item.item_name)}`}
                  className="mt-3 font-semibold text-[#6D28D9] hover:underline"
                >
                  Open Report Details →
                </Link>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
