import React, { useState } from 'react';
import { AlertTriangle, Cpu, FilePlus2, Lock, ShieldAlert } from 'lucide-react';
import Card from '../components/Card';
import Input from '../components/Input';
import Select from '../components/Select';
import Textarea from '../components/Textarea';
import Button from '../components/Button';
import ImageUploader from '../components/ImageUploader';
import Modal from '../components/Modal';
import Badge from '../components/Badge';
import StatusIndicator from '../components/StatusIndicator';
import {
  ITEM_CATEGORIES,
  ITEM_CONDITIONS,
  validateFoundReport,
} from '../utils';
import { useToast } from '../context/ToastContext';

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
};

const AI_ANALYSIS_SLOTS = [
  { label: 'Detected Item Category', value: 'Pending Gemini Vision API' },
  { label: 'Detected Colour', value: 'Pending Gemini Vision API' },
  { label: 'Visible Brand', value: 'Pending Gemini Vision API' },
  { label: 'Material', value: 'Pending Gemini Vision API' },
  { label: 'Distinguishing Characteristics', value: 'Pending Gemini Vision API' },
];

export default function ReportFoundPage() {
  const { addToast } = useToast();
  const [values, setValues] = useState(INITIAL_VALUES);
  const [imageFile, setImageFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);

  const updateField = (field, value) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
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
    setConfirmModalOpen(true);
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
          <p>
            <strong>Phase 2 Frontend Validation Ready:</strong> Backend persistence (
            <code>POST /api/reports/found</code>) and live Gemini Vision extraction are
            scheduled for Phase 3. No fake AI analysis is generated.
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Report a Found Item"
          subtitle="Log public item details and separate confidential verification traits."
          action={<Badge variant="success">Found Report Form</Badge>}
        >
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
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
              helperText="Upload a clear photo for Phase 3 Gemini Vision analysis (JPG, JPEG, PNG, WEBP, max 5 MB)."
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
                    These details are strictly confidential, will{' '}
                    <strong className="text-[#0F172A]">
                      never appear in public listings
                    </strong>
                    , and will only be used by the Verification Agent to test
                    claimants (e.g., hidden identifying marks, wallet inner lining,
                    distinctive scratches, engraved initials, or non-public contents).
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
                onClick={() => {
                  setValues(INITIAL_VALUES);
                  setImageFile(null);
                  setErrors({});
                }}
              >
                Reset Form
              </Button>
              <Button type="submit" variant="primary" icon={FilePlus2}>
                Review &amp; Submit Found Report
              </Button>
            </div>
          </form>
        </Card>

        {/* AI Image Analysis Panel */}
        <div className="space-y-6">
          <Card
            title="AI Image Analysis"
            subtitle="VisionAgent multimodal output"
            action={<StatusIndicator status="pending" label="Pending Integration" />}
          >
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/60 p-3.5 text-xs text-[#0F172A]">
              <div className="flex items-start gap-2">
                <Cpu className="mt-0.5 h-4 w-4 shrink-0 text-[#4F46E5]" />
                <span>
                  {imageFile
                    ? `Image "${imageFile.name}" staged locally. Real Gemini Vision extraction will run automatically after Phase 3 upload APIs are connected.`
                    : 'Upload an image on the left to prepare it for VisionAgent extraction. No simulated detections are shown.'}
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
                Keep serial numbers, card digits, and hidden marks inside the
                confidential box so claimants must prove true ownership.
              </p>
            </div>
          </Card>
        </div>
      </div>

      <Modal
        isOpen={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        title="Found Report Validation Complete"
        subtitle="Preview of public vs confidential payload split"
        footer={
          <Button variant="primary" onClick={() => setConfirmModalOpen(false)}>
            Close Preview
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <strong>Backend Submission Pending:</strong> Client-side validation passed,
            but no database record was created (`POST /api/reports/found` belongs to
            Phase 3).
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs space-y-2">
            <p>
              <strong className="text-[#64748B]">Public Title:</strong>{' '}
              <span className="font-semibold text-[#0F172A]">{values.itemName}</span>
            </p>
            <p>
              <strong className="text-[#64748B]">Category &amp; Condition:</strong>{' '}
              <span className="font-semibold text-[#0F172A]">
                {values.category} • {values.condition}
              </span>
            </p>
            <p>
              <strong className="text-[#64748B]">Found At:</strong>{' '}
              <span className="font-semibold text-[#0F172A]">
                {values.foundLocation} ({values.dateFound} {values.timeFound})
              </span>
            </p>
            <p>
              <strong className="text-[#64748B]">Storage Desk:</strong>{' '}
              <span className="font-semibold text-[#0F172A]">
                {values.storageLocation}
              </span>
            </p>
            <p>
              <strong className="text-[#64748B]">Confidential Verification Notes:</strong>{' '}
              <span className="font-semibold text-[#6D28D9]">
                Captured securely (masked from public listings)
              </span>
            </p>
          </div>
        </div>
      </Modal>
    </div>
  );
}
