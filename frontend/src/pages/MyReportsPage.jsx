import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit3, FolderKanban, Package, Sparkles, Trash2 } from 'lucide-react';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Card from '../components/Card';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import ErrorState from '../components/ErrorState';
import Input from '../components/Input';
import LoadingSpinner from '../components/LoadingSpinner';
import Modal from '../components/Modal';
import Textarea from '../components/Textarea';
import { REPORT_STATUSES } from '../utils';
import { useToast } from '../context/ToastContext';
import { reportService } from '../services/reportService';
import { extractApiError, resolveMediaUrl } from '../services/api';

export default function MyReportsPage() {
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState('lost'); // lost | found
  const [reports, setReports] = useState({ lost_reports: [], found_reports: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [editingReport, setEditingReport] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingReport, setDeletingReport] = useState(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await reportService.getMyReports();
      setReports(data);
    } catch (err) {
      setError(extractApiError(err, 'Failed to load your reports.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const visibleReports =
    activeTab === 'lost' ? reports.lost_reports : reports.found_reports;

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingReport) return;

    setSavingEdit(true);
    try {
      if (editingReport.type === 'lost') {
        await reportService.updateLostReport(editingReport.id, {
          item_name: editingReport.item_name,
          last_seen_location: editingReport.locationField,
          description: editingReport.description,
        });
      } else {
        await reportService.updateFoundReport(editingReport.id, {
          item_name: editingReport.item_name,
          found_location: editingReport.locationField,
          description: editingReport.description,
        });
      }
      addToast({
        type: 'success',
        title: 'Report Updated',
        message: 'Changes persisted to SQLite.',
      });
      setEditingReport(null);
      await loadReports();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Update Failed',
        message: extractApiError(err),
      });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingReport) return;
    try {
      if (deletingReport.type === 'lost') {
        await reportService.deleteLostReport(deletingReport.id);
      } else {
        await reportService.deleteFoundReport(deletingReport.id);
      }
      addToast({
        type: 'success',
        title: 'Report Deleted',
        message: 'The report was removed from SQLite.',
      });
      await loadReports();
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Delete Failed',
        message: extractApiError(err),
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('lost')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              activeTab === 'lost'
                ? 'bg-[#6D28D9] text-white'
                : 'text-[#64748B] hover:bg-slate-50'
            }`}
          >
            My Lost Reports ({reports.lost_reports.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('found')}
            className={`rounded-xl px-4 py-2 text-xs font-semibold ${
              activeTab === 'found'
                ? 'bg-[#4F46E5] text-white'
                : 'text-[#64748B] hover:bg-slate-50'
            }`}
          >
            My Found Reports ({reports.found_reports.length})
          </button>
        </div>

        <Link to={activeTab === 'lost' ? '/app/report-lost' : '/app/report-found'}>
          <Button variant="outline" size="sm">
            New {activeTab === 'lost' ? 'Lost' : 'Found'} Report
          </Button>
        </Link>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading your reports..." />
      ) : error ? (
        <ErrorState
          title="Could Not Load Your Reports"
          message={error}
          onRetry={loadReports}
        />
      ) : visibleReports.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={`No ${activeTab === 'lost' ? 'Lost' : 'Found'} Reports Found`}
          description="You haven't submitted any reports in this category yet."
          action={
            <Link to={activeTab === 'lost' ? '/app/report-lost' : '/app/report-found'}>
              <Button variant="primary" size="sm">
                Create {activeTab === 'lost' ? 'Lost' : 'Found'} Report
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {visibleReports.map((report) => {
            const currentStepIdx = Math.max(0, REPORT_STATUSES.indexOf(report.status));
            const location =
              report.type === 'lost'
                ? report.last_seen_location
                : report.found_location;
            const imgSrc = resolveMediaUrl(report.image_url);
            const code = `${report.type.toUpperCase()}-${report.id}`;

            return (
              <Card
                key={code}
                title={report.item_name}
                subtitle={`${code} • ${report.category} • ${location}`}
                action={<Badge variant="primary">{report.status}</Badge>}
              >
                <div className="flex flex-col gap-4 sm:flex-row">
                  <div className="flex h-24 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[#E2E8F0] bg-slate-100 sm:w-28">
                    {imgSrc ? (
                      <img
                        src={imgSrc}
                        alt={report.item_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Package className="h-6 w-6 text-slate-400" />
                    )}
                  </div>
                  <div className="flex-1 space-y-2">
                    <p className="text-xs leading-relaxed text-[#64748B]">
                      {report.description}
                    </p>
                    <p className="text-[11px] text-[#64748B]">
                      Submitted:{' '}
                      <strong className="text-[#0F172A]">
                        {new Date(report.created_at).toLocaleString()}
                      </strong>{' '}
                      • Matches: <strong className="text-[#0F172A]">{report.match_count}</strong>
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8">
                  {REPORT_STATUSES.map((st, idx) => (
                    <div
                      key={st}
                      className={`rounded-lg border px-2 py-1.5 text-center text-[10px] font-medium ${
                        idx <= currentStepIdx
                          ? 'border-violet-200 bg-violet-50 text-[#6D28D9]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-slate-400'
                      }`}
                    >
                      {st}
                    </div>
                  ))}
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
                  <Link
                    to="/app/matches"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6D28D9] hover:underline"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Associated Matches ({report.match_count})
                  </Link>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      icon={Edit3}
                      onClick={() =>
                        setEditingReport({
                          ...report,
                          locationField: location,
                        })
                      }
                    >
                      Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      onClick={() => setDeletingReport(report)}
                      className="text-[#EF4444] hover:bg-red-50 hover:text-[#EF4444]"
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={Boolean(editingReport)}
        onClose={() => setEditingReport(null)}
        title="Edit Report"
        subtitle={
          editingReport
            ? `Updating ${editingReport.type.toUpperCase()}-${editingReport.id}`
            : ''
        }
      >
        {editingReport && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <Input
              label="Item Name"
              value={editingReport.item_name}
              onChange={(e) =>
                setEditingReport((prev) => ({ ...prev, item_name: e.target.value }))
              }
              required
            />
            <Input
              label="Location"
              value={editingReport.locationField}
              onChange={(e) =>
                setEditingReport((prev) => ({
                  ...prev,
                  locationField: e.target.value,
                }))
              }
              required
            />
            <Textarea
              label="Description"
              value={editingReport.description}
              onChange={(e) =>
                setEditingReport((prev) => ({
                  ...prev,
                  description: e.target.value,
                }))
              }
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setEditingReport(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={savingEdit}>
                Save Changes
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deletingReport)}
        onClose={() => setDeletingReport(null)}
        onConfirm={handleConfirmDelete}
        title="Delete Report?"
        variant="danger"
        confirmLabel="Delete Report"
        description={`This will permanently delete "${deletingReport?.item_name || ''}" and any attached image from SQLite.`}
      />
    </div>
  );
}
