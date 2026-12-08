import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, FileSearch, ShieldCheck } from 'lucide-react';
import Card from '../components/Card';
import Input from '../components/Input';
import Select from '../components/Select';
import Textarea from '../components/Textarea';
import Button from '../components/Button';
import ImageUploader from '../components/ImageUploader';
import Modal from '../components/Modal';
import Badge from '../components/Badge';
import LocationPickerMap from '../components/LocationPickerMap';
import {
  CONTACT_PREFERENCES,
  ITEM_CATEGORIES,
  validateLostReport,
} from '../utils';
import { useToast } from '../context/ToastContext';
import { extractApiError, resolveMediaUrl } from '../services/api';
import { reportService } from '../services/reportService';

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
  latitude: null,
  longitude: null,
};

export default function ReportLostPage() {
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
    const validationErrors = validateLostReport(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      addToast({
        type: 'error',
        title: 'Check Required Fields',
        message: 'Please fix the highlighted validation errors before submitting.',
      });
      return;
    }

    const formData = new FormData();
    formData.append('item_name', values.itemName.trim());
    formData.append('category', values.category);
    formData.append('description', values.description.trim());
    formData.append('colour', values.primaryColor.trim());
    if (values.brand.trim()) formData.append('brand', values.brand.trim());
    formData.append('last_seen_location', values.lastSeenLocation.trim());
    if (values.latitude !== null && values.longitude !== null) {
      formData.append('latitude', String(values.latitude));
      formData.append('longitude', String(values.longitude));
    }
    formData.append('date_lost', values.dateLost);
    formData.append('time_lost', values.timeLost);
    if (values.distinguishingFeatures.trim()) {
      formData.append('distinguishing_features', values.distinguishingFeatures.trim());
    }
    formData.append('contact_preference', values.contactPreference);
    if (imageFile) {
      formData.append('image', imageFile);
    }

    setSubmitting(true);
    try {
      const created = await reportService.createLostReport(formData);
      setSavedReport(created);
      setValues(INITIAL_VALUES);
      setImageFile(null);
      addToast({
        type: 'success',
        title: 'Lost Report Saved',
        message: `Report LOST-${created.id} persisted to database.`,
      });
    } catch (err) {
      const msg = extractApiError(err, 'Failed to submit lost report.');
      setApiError(msg);
      addToast({ type: 'error', title: 'Submission Failed', message: msg });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card
        title="Report a Lost Item"
        subtitle="Submit verified details to store your report in SQLite. Uploading an image is optional."
        action={<Badge variant="warning">Lost Report Form</Badge>}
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

          <LocationPickerMap
            latitude={values.latitude}
            longitude={values.longitude}
            pinColor="#F59E0B"
            onChange={(lat, lon) =>
              setValues((prev) => ({ ...prev, latitude: lat, longitude: lon }))
            }
          />

          <Textarea
            label="Distinguishing Features"
            name="distinguishingFeatures"
            rows={3}
            placeholder="Stickers, keychains, engraving, minor scratches, or case details..."
            helperText="Detailed traits help verify ownership accurately."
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
              icon={FileSearch}
              loading={submitting}
            >
              Submit Lost Report
            </Button>
          </div>
        </form>
      </Card>

      <Modal
        isOpen={Boolean(savedReport)}
        onClose={() => setSavedReport(null)}
        title="Lost Report Persisted"
        subtitle={savedReport ? `Saved Record ID: LOST-${savedReport.id}` : ''}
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
                Your lost item report <strong>LOST-{savedReport.id}</strong> has
                been saved to SQLite with status <strong>{savedReport.status}</strong>.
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

            <dl className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="font-medium text-[#64748B]">Item Name</dt>
                <dd className="mt-0.5 font-semibold text-[#0F172A]">
                  {savedReport.item_name}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-[#64748B]">Category</dt>
                <dd className="mt-0.5 font-semibold text-[#0F172A]">
                  {savedReport.category}
                </dd>
              </div>
              <div>
                <dt className="font-medium text-[#64748B]">Location &amp; Date</dt>
                <dd className="mt-0.5 font-semibold text-[#0F172A]">
                  {savedReport.last_seen_location} ({savedReport.date_lost})
                </dd>
              </div>
              <div>
                <dt className="font-medium text-[#64748B]">Contact Preference</dt>
                <dd className="mt-0.5 font-semibold text-[#0F172A]">
                  {savedReport.contact_preference}
                </dd>
              </div>
            </dl>

            <div className="flex items-center gap-2 text-xs text-[#64748B]">
              <ShieldCheck className="h-4 w-4 text-[#6D28D9]" />
              <span>
                AI multimodal matching will evaluate this record in Phase 4.
              </span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
