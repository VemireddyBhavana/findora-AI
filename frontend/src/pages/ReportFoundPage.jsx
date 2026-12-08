import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Cpu, FilePlus2, Lock, ShieldAlert } from 'lucide-react';
import Card from '../components/Card';
import Input from '../components/Input';
import Select from '../components/Select';
import Textarea from '../components/Textarea';
import Button from '../components/Button';
import ImageUploader from '../components/ImageUploader';
import Modal from '../components/Modal';
import Badge from '../components/Badge';
import LocationPickerMap from '../components/LocationPickerMap';
import StatusIndicator from '../components/StatusIndicator';
import {
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  validateFoundReport,
} from '../utils';
import { useToast } from '../context/ToastContext';
import { extractApiError, resolveMediaUrl } from '../services/api';
import { reportService } from '../services/reportService';

const INITIAL_VALUES = {
  itemName: '',
  category: '',
  description: '',
  foundLocation: '',
  dateFound: '',
  timeFound: '',
  condition: '',
  storageLocation: '',
  confidentialDetails: '',
  latitude: null,
  longitude: null,
};

const AI_ANALYSIS_SLOTS = [
  { label: 'Category & Item Type Extraction', value: 'Analyzed by VisionAgent + ContextAgent on submit' },
  { label: 'Primary & Secondary Colours', value: 'Extracted from uploaded photo via Gemini Vision' },
  { label: 'Visible Brand & Material', value: 'Identified automatically when visible in image' },
  { label: 'Distinguishing Characteristics', value: 'Indexed privately for matching (never fabricated)' },
  { label: 'Cross-Item Investigation', value: 'Queued automatically in background Orchestrator' },
];

export default function ReportFoundPage() {
  const { addToast } = useToast();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [imageFile, setImageFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [savedReport, setSavedReport] = useState(null);

  const updateField = (field, value) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');
    const validationErrors = validateFoundReport(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      addToast({
        type: 'error',
        title: 'Check Required Fields',
        message: 'Please complete all required found-item and confidential fields.',
      });
      return;
    }

    const formData = new FormData();
    formData.append('item_name', values.itemName.trim());
    formData.append('category', values.category);
    formData.append('description', values.description.trim());
    formData.append('found_location', values.foundLocation.trim());
    if (values.latitude !== null && values.longitude !== null) {
      formData.append('latitude', String(values.latitude));
      formData.append('longitude', String(values.longitude));
    }
    formData.append('date_found', values.dateFound);
    formData.append('time_found', values.timeFound);
    formData.append('item_condition', values.condition);
    formData.append('storage_location', values.storageLocation.trim());
    formData.append('confidential_details', values.confidentialDetails.trim());
    if (imageFile) {
      formData.append('image', imageFile);
    }

    setSubmitting(true);
    try {
      const created = await reportService.createFoundReport(formData);
      setSavedReport(created);
      setValues(INITIAL_VALUES);
      setImageFile(null);
      addToast({
        type: 'success',
        title: 'Found Report Saved',
        message: `Report FOUND-${created.id} and protected details persisted to SQLite.`,
      });
    } catch (err) {
      const msg = extractApiError(err, 'Failed to submit found report.');
      setApiError(msg);
      addToast({ type: 'error', title: 'Submission Failed', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Report a Found Item"
          subtitle="Public item details and confidential verification traits are stored in separate SQLite tables."
          action={<Badge variant="success">Found Report Form</Badge>}
        >
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            {apiError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-[#EF4444]"
              >
                {apiError}
              </div>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <Input
                label="Item Name"
                name="itemName"
                placeholder="e.g., Dark Wireless Headphones in Zip Case"
                value={values.itemName}
                onChange={(e) => updateField('itemName', e.target.value)}
                error={errors.itemName}
                required
              />

              <Select
                label="Item Category"
                name="category"
                options={ITEM_CATEGORIES}
                placeholder="Select item category"
                value={values.category}
                onChange={(e) => updateField('category', e.target.value)}
                error={errors.category}
                required
              />
            </div>

            <Textarea
              label="Public Item Description"
              name="description"
              placeholder="Describe general appearance visible publicly without revealing secret ownership traits..."
              value={values.description}
              onChange={(e) => updateField('description', e.target.value)}
              error={errors.description}
              required
            />

            <div className="grid gap-5 sm:grid-cols-3">
              <Input
                label="Found Location"
                name="foundLocation"
                placeholder="e.g., Library North Reading Wing"
                value={values.foundLocation}
                onChange={(e) => updateField('foundLocation', e.target.value)}
                error={errors.foundLocation}
                required
              />
              <Input
                label="Date Found"
                name="dateFound"
                type="date"
                value={values.dateFound}
                onChange={(e) => updateField('dateFound', e.target.value)}
                error={errors.dateFound}
                required
              />
              <Input
                label="Approximate Time Found"
                name="timeFound"
                type="time"
                value={values.timeFound}
                onChange={(e) => updateField('timeFound', e.target.value)}
                error={errors.timeFound}
                required
              />
            </div>

            <LocationPickerMap
              latitude={values.latitude}
              longitude={values.longitude}
              pinColor="#16A34A"
              onChange={(lat, lon) =>
                setValues((prev) => ({ ...prev, latitude: lat, longitude: lon }))
              }
            />

            <div className="grid gap-5 sm:grid-cols-2">
              <Select
                label="Item Condition"
                name="condition"
                options={ITEM_CONDITIONS}
                placeholder="Select condition"
                value={values.condition}
                onChange={(e) => updateField('condition', e.target.value)}
                error={errors.condition}
                required
              />

              <Input
                label="Current Storage / Collection Location"
                name="storageLocation"
                placeholder="e.g., Main Security Desk — Locker B2"
                value={values.storageLocation}
                onChange={(e) => updateField('storageLocation', e.target.value)}
                error={errors.storageLocation}
                required
              />
            </div>

            <ImageUploader
              label="Item Image"
              file={imageFile}
              onChange={setImageFile}
              helperText="Stored securely with EXIF/GPS metadata stripped (JPG, JPEG, PNG, WEBP, max 5 MB)."
            />

            {/* Confidential Ownership Details Section */}
            <div className="rounded-2xl border border-violet-200 bg-violet-50/40 p-5">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#6D28D9] text-white">
                  <Lock className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0F172A]">
                    Confidential Ownership Verification Details
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                    These details are stored in a protected table,{' '}
                    <strong className="text-[#0F172A]">
                      never appear in public listings
                    </strong>
                    , and are reserved for ownership verification.
                  </p>
                </div>
              </div>

              <Textarea
                className="mt-4"
                label="Non-Public Identifying Characteristics"
                name="confidentialDetails"
                rows={3}
                placeholder="e.g., Red inner pocket lining, small scratch near USB-C port, sticker inside lid..."
                value={values.confidentialDetails}
                onChange={(e) => updateField('confidentialDetails', e.target.value)}
                error={errors.confidentialDetails}
                required
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E2E8F0] pt-5">
              <Button
                type="button"
                variant="outline"
                disabled={submitting}
                onClick={() => {
                  setValues(INITIAL_VALUES);
                  setImageFile(null);
                  setErrors({});
                  setApiError('');
                }}
              >
                Reset Form
              </Button>
              <Button
                type="submit"
                variant="primary"
                icon={FilePlus2}
                loading={submitting}
              >
                Submit Found Report
              </Button>
            </div>
          </form>
        </Card>

        {/* AI Image Analysis Panel */}
        <div className="space-y-6">
          <Card
            title="AI Image Analysis"
            subtitle="Automatic VisionAgent multimodal pipeline"
            action={<StatusIndicator status="completed" label="Auto-Triggered" />}
          >
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5 text-xs text-[#0F172A]">
              <div className="flex items-start gap-2">
                <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#4F46E5]" />
                <span>
                  {imageFile
                    ? `Image "${imageFile.name}" will be EXIF-stripped, saved, and analyzed by Gemini VisionAgent automatically on submission.`
                    : 'Upload a clear item photograph so VisionAgent can extract visual attributes automatically upon submission.'}
                </span>
              </div>
            </div>

            <dl className="mt-4 space-y-3">
              {AI_ANALYSIS_SLOTS.map((slot) => (
                <div
                  key={slot.label}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5"
                >
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                    {slot.label}
                  </dt>
                  <dd className="mt-1 text-xs font-medium text-slate-400">
                    {slot.value}
                  </dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card title="Privacy Protection" subtitle="Anti-fraud safeguards">
            <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[#64748B]">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" />
              <p>
                Uploaded images automatically have EXIF and GPS metadata stripped
                before saving to disk. Confidential notes never leave the private
                database table.
              </p>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        isOpen={Boolean(savedReport)}
        onClose={() => setSavedReport(null)}
        title="Found Report Persisted"
        subtitle={savedReport ? `Saved Record ID: FOUND-${savedReport.id}` : ''}
        footer={
          <>
            <Button variant="outline" onClick={() => setSavedReport(null)}>
              Submit Another
            </Button>
            <Link to="/app/my-reports">
              <Button variant="primary">View My Reports</Button>
            </Link>
          </>
        }
      >
        {savedReport && (
          <div className="space-y-4">
            <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
              <span>
                Found report <strong>FOUND-{savedReport.id}</strong> is saved in
                SQLite with confidential verification traits isolated from public
                listings.
              </span>
            </div>

            {savedReport.image_url && (
              <div className="flex h-40 items-center justify-center rounded-xl border border-[#E2E8F0] bg-slate-100">
                <img
                  src={resolveMediaUrl(savedReport.image_url)}
                  alt={savedReport.item_name}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            )}

            <div className="space-y-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs">
              <p>
                <strong className="text-[#64748B]">Public Title:</strong>{' '}
                <span className="font-semibold text-[#0F172A]">
                  {savedReport.item_name}
                </span>
              </p>
              <p>
                <strong className="text-[#64748B]">Category &amp; Condition:</strong>{' '}
                <span className="font-semibold text-[#0F172A]">
                  {savedReport.category} • {savedReport.item_condition}
                </span>
              </p>
              <p>
                <strong className="text-[#64748B]">Found At:</strong>{' '}
                <span className="font-semibold text-[#0F172A]">
                  {savedReport.found_location} ({savedReport.date_found})
                </span>
              </p>
              <p>
                <strong className="text-[#64748B]">Storage Desk:</strong>{' '}
                <span className="font-semibold text-[#0F172A]">
                  {savedReport.storage_location}
                </span>
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
