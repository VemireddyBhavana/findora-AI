import React, { useState } from 'react';
import { AlertTriangle, FileSearch, ShieldCheck } from 'lucide-react';
import Card from '../components/Card';
import Input from '../components/Input';
import Select from '../components/Select';
import Textarea from '../components/Textarea';
import Button from '../components/Button';
import ImageUploader from '../components/ImageUploader';
import Modal from '../components/Modal';
import Badge from '../components/Badge';
import {
  CONTACT_PREFERENCES,
  ITEM_CATEGORIES,
  validateLostReport,
} from '../utils';
import { useToast } from '../context/ToastContext';

const INITIAL_VALUES = {
  itemName: '',
  category: '',
  description: '',
  primaryColor: '',
  brand: '',
  lastSeenLocation: '',
  dateLost: '',
  timeLost: '',
  distinguishingFeatures: '',
  contactPreference: 'In-App Notification',
};

export default function ReportLostPage() {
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
    const validationErrors = validateLostReport(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      addToast({
        type: 'error',
        title: 'Check Required Fields',
        message: 'Please fix the highlighted validation errors before continuing.',
      });
      return;
    }
    setConfirmModalOpen(true);
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
          <p>
            <strong>Phase 2 Frontend Validation Ready:</strong> Submitting this form
            validates all required fields and opens a submission preview. Backend
            database storage (`POST /api/reports/lost`) will be connected in Phase 3.
          </p>
        </div>
      </div>

      <Card
        title="Report a Lost Item"
        subtitle="Provide accurate details to help Findora AI identify matching found reports. Uploading an image is optional."
        action={<Badge variant="warning">Lost Report Form</Badge>}
      >
        <form onSubmit={handleSubmit} className="space-y-6" noValidate>
          <div className="grid gap-5 sm:grid-cols-2">
            <Input
              label="Item Name"
              name="itemName"
              placeholder="e.g., Matte Black Sony Headphones"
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
            label="Item Description"
            name="description"
            placeholder="Describe appearance, contents, or context where the item was misplaced..."
            value={values.description}
            onChange={(e) => updateField('description', e.target.value)}
            error={errors.description}
            required
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <Input
              label="Primary Colour"
              name="primaryColor"
              placeholder="e.g., Navy Blue, Matte Black"
              value={values.primaryColor}
              onChange={(e) => updateField('primaryColor', e.target.value)}
              error={errors.primaryColor}
              required
            />

            <Input
              label="Brand (if known)"
              name="brand"
              placeholder="e.g., Apple, Dell, Wildcraft (optional)"
              value={values.brand}
              onChange={(e) => updateField('brand', e.target.value)}
            />
          </div>

          <div className="grid gap-5 sm:grid-cols-3">
            <Input
              label="Last Seen Location"
              name="lastSeenLocation"
              placeholder="e.g., Central Library 2nd Floor"
              value={values.lastSeenLocation}
              onChange={(e) => updateField('lastSeenLocation', e.target.value)}
              error={errors.lastSeenLocation}
              required
              className="sm:col-span-1"
            />

            <Input
              label="Date Lost"
              name="dateLost"
              type="date"
              value={values.dateLost}
              onChange={(e) => updateField('dateLost', e.target.value)}
              error={errors.dateLost}
              required
            />

            <Input
              label="Approximate Time Lost"
              name="timeLost"
              type="time"
              value={values.timeLost}
              onChange={(e) => updateField('timeLost', e.target.value)}
              error={errors.timeLost}
              required
            />
          </div>

          <Textarea
            label="Distinguishing Features"
            name="distinguishingFeatures"
            rows={3}
            placeholder="Stickers, keychains, engraving, minor scratches, or case details..."
            helperText="Detailed traits help VerificationAgent confirm your ownership accurately."
            value={values.distinguishingFeatures}
            onChange={(e) => updateField('distinguishingFeatures', e.target.value)}
          />

          <ImageUploader
            label="Item Photo"
            optional
            file={imageFile}
            onChange={setImageFile}
            helperText="Optional for lost items. Accepted: JPG, JPEG, PNG, WEBP up to 5 MB."
          />

          <Select
            label="Contact Preference"
            name="contactPreference"
            options={CONTACT_PREFERENCES}
            value={values.contactPreference}
            onChange={(e) => updateField('contactPreference', e.target.value)}
            error={errors.contactPreference}
            required
          />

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
            <Button type="submit" variant="primary" icon={FileSearch}>
              Review &amp; Submit Lost Report
            </Button>
          </div>
        </form>
      </Card>

      <Modal
        isOpen={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        title="Lost Report Validation Complete"
        subtitle="Review your validated payload before Phase 3 backend submission"
        footer={
          <Button variant="primary" onClick={() => setConfirmModalOpen(false)}>
            Close Preview
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <strong>Backend Submission Pending:</strong> Your report was validated on the
            client, but has <strong>not</strong> been saved to SQLite yet because the
            Phase 3 report API (`POST /api/reports/lost`) is pending implementation.
          </div>

          <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
            <div>
              <dt className="font-medium text-[#64748B]">Item Name</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">{values.itemName}</dd>
            </div>
            <div>
              <dt className="font-medium text-[#64748B]">Category</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">{values.category}</dd>
            </div>
            <div>
              <dt className="font-medium text-[#64748B]">Primary Colour</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">{values.primaryColor}</dd>
            </div>
            <div>
              <dt className="font-medium text-[#64748B]">Location &amp; Time</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {values.lastSeenLocation} ({values.dateLost} {values.timeLost})
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[#64748B]">Image Attached</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {imageFile ? imageFile.name : 'No image (text-only report)'}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-[#64748B]">Contact Preference</dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">
                {values.contactPreference}
              </dd>
            </div>
          </dl>

          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <ShieldCheck className="h-4 w-4 text-[#6D28D9]" />
            <span>
              When Phase 3 is enabled, OrchestratorAgent will automatically start
              cross-matching this report.
            </span>
          </div>
        </div>
      </Modal>
    </div>
  );
}
