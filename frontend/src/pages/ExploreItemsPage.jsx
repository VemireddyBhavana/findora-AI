import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Compass,
  FilePlus2,
  FileSearch,
  LayoutGrid,
  List,
  MapPin,
  Package,
  Search,
  ShieldCheck,
} from 'lucide-react';
import Button from '../components/Button';
import Badge from '../components/Badge';
import ItemCard from '../components/ItemCard';
import Modal from '../components/Modal';
import EmptyState from '../components/EmptyState';
import { ITEM_CATEGORIES, REPORT_STATUSES } from '../utils';

export default function ExploreItemsPage() {
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [activeTab, setActiveTab] = useState('all'); // all | lost | found
  const [categoryFilter, setCategoryFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useState('grid');
  const [selectedItem, setSelectedItem] = useState(null);

  // Real items will populate from GET /api/reports in Phase 3; zero dummy listings.
  const items = useMemo(() => [], []);

  const uniqueLocations = useMemo(
    () => Array.from(new Set(items.map((item) => item.location))),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (activeTab !== 'all' && item.type !== activeTab) return false;
      if (categoryFilter && item.category !== categoryFilter) return false;
      if (locationFilter && item.location !== locationFilter) return false;
      if (dateFilter && item.date !== dateFilter) return false;
      if (statusFilter && item.status !== statusFilter) return false;
      if (q) {
        const haystack =
          `${item.name} ${item.description} ${item.category} ${item.location}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    activeTab,
    categoryFilter,
    dateFilter,
    items,
    locationFilter,
    search,
    statusFilter,
  ]);

  const clearFilters = () => {
    setSearch('');
    setActiveTab('all');
    setCategoryFilter('');
    setLocationFilter('');
    setDateFilter('');
    setStatusFilter('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
        <div className="flex items-center gap-2">
          <Badge variant="warning">Pending Backend — Phase 3</Badge>
          <span>
            Public item listings will load directly from SQLite via{' '}
            <code>GET /api/reports</code>. Confidential ownership details are
            never exposed publicly.
          </span>
        </div>
        <span className="font-semibold text-[#0F172A]">
          {filteredItems.length} item(s)
        </span>
      </div>

      {/* Tabs + Search + Filters */}
      <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="inline-flex rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1">
            {[
              { id: 'all', label: 'All Items' },
              { id: 'lost', label: 'Lost Items' },
              { id: 'found', label: 'Found Items' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  activeTab === tab.id
                    ? 'bg-white text-[#6D28D9] shadow-xs'
                    : 'text-[#64748B] hover:text-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`rounded-lg border p-2 ${
                viewMode === 'grid'
                  ? 'border-[#6D28D9] bg-violet-50 text-[#6D28D9]'
                  : 'border-[#E2E8F0] text-[#64748B]'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`rounded-lg border p-2 ${
                viewMode === 'list'
                  ? 'border-[#6D28D9] bg-violet-50 text-[#6D28D9]'
                  : 'border-[#E2E8F0] text-[#64748B]'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search item name, description, or location..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 pr-3.5 pl-10 text-xs text-[#0F172A] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-xs text-[#0F172A]"
          >
            <option value="">All Categories</option>
            {ITEM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            aria-label="Filter by location"
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-xs text-[#0F172A]"
          >
            <option value="">All Locations</option>
            {uniqueLocations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-xs text-[#0F172A]"
          >
            <option value="">All Statuses</option>
            {REPORT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <label htmlFor="dateFilter">Date:</label>
            <input
              id="dateFilter"
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs text-[#0F172A]"
            />
          </div>
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Reset Filters
          </Button>
        </div>
      </div>

      {/* Results */}
      {filteredItems.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No Public Items Available Yet"
          description="No real lost or found item records exist in the database yet. Once Phase 3 report APIs are implemented, submitted public items will be searchable and filterable here."
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              <Link to="/app/report-lost">
                <Button variant="primary" size="sm" icon={FileSearch}>
                  Report Lost Item
                </Button>
              </Link>
              <Link to="/app/report-found">
                <Button variant="outline" size="sm" icon={FilePlus2}>
                  Report Found Item
                </Button>
              </Link>
            </div>
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredItems.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              view="grid"
              onViewDetails={setSelectedItem}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              view="list"
              onViewDetails={setSelectedItem}
            />
          ))}
        </div>
      )}

      {/* Public Item Details Modal (ready for Phase 3 real item payloads) */}
      <Modal
        isOpen={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.name || 'Item Details'}
        subtitle={`Reference ID: ${selectedItem?.id || ''} • Public Listing View`}
        footer={
          <>
            <Button variant="outline" onClick={() => setSelectedItem(null)}>
              Close
            </Button>
            <Link to="/app/verification">
              <Button variant="primary" icon={ShieldCheck}>
                Start Ownership Verification
              </Button>
            </Link>
          </>
        }
      >
        {selectedItem && (
          <div className="space-y-4">
            <div className="flex h-44 items-center justify-center rounded-2xl border border-[#E2E8F0] bg-slate-100">
              {selectedItem.imageUrl ? (
                <img
                  src={selectedItem.imageUrl}
                  alt={selectedItem.name}
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center text-slate-400">
                  <Package className="h-10 w-10" />
                  <span className="mt-1 text-xs">No public photo uploaded</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <Badge variant={selectedItem.type === 'lost' ? 'warning' : 'success'}>
                {selectedItem.type === 'lost' ? 'Lost Item' : 'Found Item'}
              </Badge>
              <Badge variant="neutral">{selectedItem.category}</Badge>
              <Badge variant="primary">{selectedItem.status}</Badge>
            </div>

            <p className="text-sm leading-relaxed text-[#0F172A]">
              {selectedItem.description}
            </p>

            <div className="grid gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
              <div className="flex items-center gap-2 text-[#64748B]">
                <MapPin className="h-4 w-4 text-[#6D28D9]" />
                <span>{selectedItem.location}</span>
              </div>
              <div className="flex items-center gap-2 text-[#64748B]">
                <Calendar className="h-4 w-4 text-[#4F46E5]" />
                <span>
                  {selectedItem.date}{' '}
                  {selectedItem.time ? `at ${selectedItem.time}` : ''}
                </span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
