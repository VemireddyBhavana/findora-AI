import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Calendar,
  Compass,
  Cpu,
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
import ErrorState from '../components/ErrorState';
import LoadingSpinner from '../components/LoadingSpinner';
import StatusIndicator from '../components/StatusIndicator';
import { ITEM_CATEGORIES, REPORT_STATUSES } from '../utils';
import { reportService } from '../services/reportService';
import { extractApiError, resolveMediaUrl } from '../services/api';

export default function ExploreItemsPage() {
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get('q') || '');
  const [activeTab, setActiveTab] = useState('all'); // all | lost | found
  const [categoryFilter, setCategoryFilter] = useState('');
  const [colourFilter, setColourFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [page, setPage] = useState(1);
  const [viewMode, setViewMode] = useState('grid');
  const [selectedItem, setSelectedItem] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  const [data, setData] = useState({ items: [], total: 0, page: 1, total_pages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const id = setTimeout(() => setDebouncedSearch(search), 250);
    return () => clearTimeout(id);
  }, [search]);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = {
        item_type: activeTab,
        sort: sortOrder,
        page,
        page_size: 12,
      };
      if (debouncedSearch.trim()) params.q = debouncedSearch.trim();
      if (categoryFilter) params.category = categoryFilter;
      if (colourFilter.trim()) params.colour = colourFilter.trim();
      if (locationFilter.trim()) params.location = locationFilter.trim();
      if (dateFilter) {
        params.date_from = dateFilter;
        params.date_to = dateFilter;
      }
      if (statusFilter) params.status = statusFilter;

      const res = await reportService.listPublicItems(params);
      setData(res);
    } catch (err) {
      setError(extractApiError(err, 'Failed to fetch public items.'));
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    categoryFilter,
    colourFilter,
    dateFilter,
    debouncedSearch,
    locationFilter,
    page,
    sortOrder,
    statusFilter,
  ]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  useEffect(() => {
    if (!selectedItem) {
      setAnalysis(null);
      return;
    }
    let cancelled = false;
    setAnalysisLoading(true);
    reportService
      .getReportAnalysis(selectedItem.type, selectedItem.id)
      .then((res) => {
        if (!cancelled) setAnalysis(res);
      })
      .catch(() => {
        if (!cancelled) setAnalysis(null);
      })
      .finally(() => {
        if (!cancelled) setAnalysisLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedItem]);

  const clearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setActiveTab('all');
    setCategoryFilter('');
    setColourFilter('');
    setLocationFilter('');
    setDateFilter('');
    setStatusFilter('');
    setSortOrder('newest');
    setPage(1);
  };

  const imgAnalysis = analysis?.image_analysis;

  return (
    <div className="space-y-6">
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
                onClick={() => {
                  setActiveTab(tab.id);
                  setPage(1);
                }}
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

          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-[#64748B]">
              {data.total} item(s)
            </span>
            <div className="flex items-center gap-1.5">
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
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B]" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search item name, description, or location..."
              className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 pr-3.5 pl-10 text-xs text-[#0F172A] focus:border-[#6D28D9] focus:bg-white focus:outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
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

          <input
            type="text"
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by location..."
            aria-label="Filter by location"
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-xs text-[#0F172A]"
          />

          <input
            type="text"
            value={colourFilter}
            onChange={(e) => {
              setColourFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by colour..."
            aria-label="Filter by colour"
            className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-xs text-[#0F172A]"
          />

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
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
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#64748B]">
            <div className="flex items-center gap-2">
              <label htmlFor="dateFilter">Date:</label>
              <input
                id="dateFilter"
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-xs text-[#0F172A]"
              />
            </div>
            <select
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value)}
              aria-label="Sort items"
              className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs text-[#0F172A]"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
            </select>
          </div>
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Reset Filters
          </Button>
        </div>
      </div>

      {/* Results */}
      {loading ? (
        <LoadingSpinner label="Loading public reports from SQLite..." />
      ) : error ? (
        <ErrorState
          title="Could Not Load Public Reports"
          message={error}
          onRetry={fetchItems}
        />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Compass}
          title="No Matching Items Found"
          description="No real lost or found reports match the current filters."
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
          {data.items.map((item) => (
            <ItemCard
              key={item.report_key}
              item={item}
              view="grid"
              onViewDetails={setSelectedItem}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {data.items.map((item) => (
            <ItemCard
              key={item.report_key}
              item={item}
              view="list"
              onViewDetails={setSelectedItem}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      {data.total_pages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-xs font-medium text-[#64748B]">
            Page {data.page} of {data.total_pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= data.total_pages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      )}

      {/* Public Item Details + AI Image Analysis Modal */}
      <Modal
        isOpen={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.item_name || 'Item Details'}
        subtitle={`Reference ID: ${selectedItem?.report_key || ''} • Public Listing View`}
        footer={
          <>
            <Button variant="outline" onClick={() => setSelectedItem(null)}>
              Close
            </Button>
            <Link to="/app/matches">
              <Button variant="primary" icon={ShieldCheck}>
                Check AI Matches
              </Button>
            </Link>
          </>
        }
      >
        {selectedItem && (
          <div className="space-y-4">
            <div className="flex h-48 items-center justify-center overflow-hidden rounded-2xl border border-[#E2E8F0] bg-slate-100">
              {selectedItem.image_url ? (
                <img
                  src={resolveMediaUrl(selectedItem.image_url)}
                  alt={selectedItem.item_name}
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
                  {selectedItem.event_date}{' '}
                  {selectedItem.event_time ? `at ${selectedItem.event_time}` : ''}
                </span>
              </div>
            </div>

            {/* Persisted Gemini AI Image Analysis Section */}
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#0F172A]">
                  <Cpu className="h-4 w-4 text-[#4F46E5]" />
                  AI Image Analysis
                </span>
                <StatusIndicator
                  status={
                    analysisLoading
                      ? 'running'
                      : analysis?.image_status === 'completed'
                        ? 'completed'
                        : analysis?.image_status === 'failed'
                          ? 'failed'
                          : analysis?.image_status === 'unavailable'
                            ? 'idle'
                            : 'pending'
                  }
                  label={
                    analysisLoading
                      ? 'Checking...'
                      : analysis?.image_status || 'pending'
                  }
                />
              </div>

              {analysis?.image_status === 'completed' && imgAnalysis ? (
                <dl className="mt-3 grid grid-cols-2 gap-2.5 text-[11px]">
                  <div>
                    <dt className="text-[#64748B]">Detected Item Type</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {imgAnalysis.item_type || 'unknown'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Detected Colours</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {[imgAnalysis.primary_colour, ...(imgAnalysis.secondary_colours || [])]
                        .filter(Boolean)
                        .join(', ') || 'unknown'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Visible Brand</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {imgAnalysis.visible_brand || 'unknown'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[#64748B]">Visible Material</dt>
                    <dd className="font-semibold text-[#0F172A]">
                      {imgAnalysis.material || 'unknown'}
                    </dd>
                  </div>
                  {imgAnalysis.distinguishing_characteristics?.length > 0 && (
                    <div className="col-span-2">
                      <dt className="text-[#64748B]">Distinguishing Visual Characteristics</dt>
                      <dd className="font-medium text-[#0F172A]">
                        {imgAnalysis.distinguishing_characteristics.join(', ')}
                      </dd>
                    </div>
                  )}
                  {imgAnalysis.analysis_limitations?.length > 0 && (
                    <div className="col-span-2">
                      <dt className="text-[#64748B]">Image Limitations</dt>
                      <dd className="text-[#64748B]">
                        {imgAnalysis.analysis_limitations.join(', ')}
                      </dd>
                    </div>
                  )}
                </dl>
              ) : analysis?.image_status === 'unavailable' ? (
                <p className="mt-2 text-[#64748B]">
                  Image analysis unavailable (no image attached to this report).
                </p>
              ) : analysis?.image_status === 'failed' ? (
                <p className="mt-2 text-[#EF4444]">
                  {analysis.error_message || 'Image analysis failed.'}
                </p>
              ) : (
                <p className="mt-2 text-[#64748B]">
                  Image analysis is pending background agent completion.
                </p>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
