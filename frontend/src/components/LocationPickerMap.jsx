import React, { useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import { Crosshair, MapPin, X } from 'lucide-react';
import Button from './Button';

function makePinIcon(color = '#6D28D9') {
  return L.divIcon({
    className: 'findora-custom-pin',
    html: `<div style="width:22px;height:22px;border-radius:9999px;background:${color};border:3px solid #FFFFFF;box-shadow:0 2px 6px rgba(15,23,42,0.35);"></div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
  });
}

const DEFAULT_CENTER = [17.385, 78.4867];

function ClickHandler({ onPick }) {
  useMapEvents({
    click(e) {
      onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    },
  });
  return null;
}

export default function LocationPickerMap({
  latitude,
  longitude,
  onChange,
  pinColor = '#6D28D9',
}) {
  const [geoError, setGeoError] = useState('');
  const [locating, setLocating] = useState(false);

  const hasCoords =
    latitude !== null &&
    latitude !== undefined &&
    longitude !== null &&
    longitude !== undefined &&
    !Number.isNaN(Number(latitude)) &&
    !Number.isNaN(Number(longitude));

  const center = hasCoords ? [Number(latitude), Number(longitude)] : DEFAULT_CENTER;

  const handleUseBrowserLocation = () => {
    setGeoError('');
    if (!navigator.geolocation) {
      setGeoError('Browser geolocation is unavailable.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange?.(
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6))
        );
        setLocating(false);
      },
      () => {
        setGeoError('Location permission denied or unavailable. Click map to pin manually.');
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-2.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <MapPin className="h-4 w-4 text-[#6D28D9]" />
          <span className="font-semibold text-[#0F172A]">
            Optional Map Pin (Public Neighborhood Approximation)
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            icon={Crosshair}
            loading={locating}
            onClick={handleUseBrowserLocation}
          >
            Use My Location
          </Button>
          {hasCoords && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={X}
              onClick={() => onChange?.(null, null)}
            >
              Clear Pin
            </Button>
          )}
        </div>
      </div>

      <p className="text-[11px] text-[#64748B]">
        Click anywhere on the map or enter coordinates manually to pin an approximate public area. Public listings round coordinates for privacy.
      </p>

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="map-lat-input" className="mb-1 block text-[11px] font-medium text-[#0F172A]">
            Latitude (-90 to 90, optional)
          </label>
          <input
            id="map-lat-input"
            type="number"
            step="0.0001"
            min="-90"
            max="90"
            value={hasCoords ? latitude : ''}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                onChange?.(null, null);
              } else {
                const parsed = Number(val);
                if (!Number.isNaN(parsed) && parsed >= -90 && parsed <= 90) {
                  onChange?.(Number(parsed.toFixed(6)), hasCoords ? Number(longitude) : DEFAULT_CENTER[1]);
                }
              }
            }}
            placeholder="e.g. 17.3850"
            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#0F172A] placeholder:text-slate-500 focus:border-[#6D28D9] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="map-lon-input" className="mb-1 block text-[11px] font-medium text-[#0F172A]">
            Longitude (-180 to 180, optional)
          </label>
          <input
            id="map-lon-input"
            type="number"
            step="0.0001"
            min="-180"
            max="180"
            value={hasCoords ? longitude : ''}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                onChange?.(null, null);
              } else {
                const parsed = Number(val);
                if (!Number.isNaN(parsed) && parsed >= -180 && parsed <= 180) {
                  onChange?.(hasCoords ? Number(latitude) : DEFAULT_CENTER[0], Number(parsed.toFixed(6)));
                }
              }
            }}
            placeholder="e.g. 78.4867"
            className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#0F172A] placeholder:text-slate-500 focus:border-[#6D28D9] focus:outline-none"
          />
        </div>
      </div>

      {geoError && <p className="text-xs text-amber-700">{geoError}</p>}

      <div className="h-56 overflow-hidden rounded-xl border border-[#E2E8F0]">
        <MapContainer
          center={center}
          zoom={hasCoords ? 15 : 12}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <ClickHandler onPick={(lat, lon) => onChange?.(lat, lon)} />
          {hasCoords && (
            <Marker position={center} icon={makePinIcon(pinColor)} />
          )}
        </MapContainer>
      </div>

      {hasCoords && (
        <p className="text-[11px] font-mono text-[#0F172A]">
          Selected pin: {Number(latitude).toFixed(5)}, {Number(longitude).toFixed(5)}
        </p>
      )}
    </div>
  );
}
