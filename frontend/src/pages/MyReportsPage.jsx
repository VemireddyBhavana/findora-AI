import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit3, FolderKanban, Sparkles, Trash2 } from 'lucide-react';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Card from '../components/Card';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import Input from '../components/Input';
import Modal from '../components/Modal';
import Textarea from '../components/Textarea';
import { REPORT_STATUSES } from '../utils';
import { useToast } from '../context/ToastContext';

export default function MyReportsPage() {
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState('lost'); // lost | found
  // Real user reports will load from GET /api/reports/mine in Phase 3.
  const reports = [];
  const [editingReport, setEditingReport] = useState(null);
  const [deletingReport, setDeletingReport] = useState(null);

  const visibleReports = reports.filter((r) => r.type === activeTab);

  const handleSaveEdit = (e) => {
    e.preventDefault();
    addToast({
      type: 'warning',
      title: 'Backend Update Pending (Phase 3)',
      message: 'Database updates require Phase 3 (`PATCH /api/reports/:id`).',
    });
    setEditingReport(null);
  };

  const handleConfirmDelete = () => {
    addToast({
      type: 'warning',
      title: 'Backend Delete Pending (Phase 3)',
      message: 'Report deletion requires Phase 3 (`DELETE /api/reports/:id`).',
    });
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
            My Lost Reports ({reports.filter((r) => r.type === 'lost').length})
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
            My Found Reports ({reports.filter((r) => r.type === 'found').length})
          </button>
          <Badge variant="warning">Pending Backend — Phase 3</Badge>
        </div>

        <Link to={activeTab === 'lost' ? '/app/report-lost' : '/app/report-found'}>
          <Button variant="outline" size="sm">
            New {activeTab === 'lost' ? 'Lost' : 'Found'} Report
          </Button>
        </Link>
      </div>

      {/* Recovery Lifecycle Stages Reference */}
      <Card
        title="Report Lifecycle Stages"
        subtitle="Status progression tracked automatically from report submission to recovery"
      >
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
          {REPORT_STATUSES.map((st) => (
            <div
              key={st}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-2 text-center text-[11px] font-medium text-[#64748B]"
            >
              {st}
            </div>
          ))}
        </div>
      </Card>

      {visibleReports.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={`No ${activeTab === 'lost' ? 'Lost' : 'Found'} Reports Found`}
          description="No reports exist in your account yet. Real user-submitted reports, status timelines, edit/delete actions, and associated matches will load here once Phase 3 report APIs are implemented."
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
            return (
              <Card
                key={report.id}
                title={report.name}
                subtitle={`${report.id} • ${report.category} • ${report.location}`}
                action={<Badge variant="primary">{report.status}</Badge>}
              >
                <p className="text-xs leading-relaxed text-[#64748B]">
                  {report.description}
                </p>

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
                    View Associated Matches
                  </Link>

                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      icon={Edit3}
                      onClick={() => setEditingReport({ ...report })}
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
        subtitle="Requires Phase 3 backend persistence"
      >
        {editingReport && (
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <Input
              label="Item Name"
              value={editingReport.name}
              onChange={(e) =>
                setEditingReport((prev) => ({ ...prev, name: e.target.value }))
              }
              required
            />
            <Input
              label="Location"
              value={editingReport.location}
              onChange={(e) =>
                setEditingReport((prev) => ({ ...prev, location: e.target.value }))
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
              <Button type="submit" variant="primary">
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
        confirmLabel="Confirm Delete"
        description={`Deleting "${deletingReport?.name || ''}" requires Phase 3 backend integration.`}
      />
    </div>
  );
}
