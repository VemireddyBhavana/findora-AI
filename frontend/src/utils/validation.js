export const ACCEPTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
];

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateImageFile(file) {
  if (!file) return null;
  if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) {
    return 'Unsupported file format. Accepted formats: JPG, JPEG, PNG, WEBP.';
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'File exceeds the 5 MB maximum upload size.';
  }
  return null;
}

export function validateEmail(email) {
  if (!email || !email.trim()) return 'Email address is required.';
  const pattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!pattern.test(email.trim())) return 'Enter a valid email address.';
  return null;
}

export function validateLostReport(values) {
  const errors = {};
  if (!values.itemName?.trim()) errors.itemName = 'Item name is required.';
  if (!values.category?.trim()) errors.category = 'Select an item category.';
  if (!values.description?.trim() || values.description.trim().length < 10) {
    errors.description = 'Provide at least 10 characters describing the item.';
  }
  if (!values.primaryColor?.trim()) errors.primaryColor = 'Primary colour is required.';
  if (!values.lastSeenLocation?.trim()) {
    errors.lastSeenLocation = 'Last seen location is required.';
  }
  if (!values.dateLost) errors.dateLost = 'Date lost is required.';
  if (!values.timeLost) errors.timeLost = 'Approximate time lost is required.';
  if (!values.contactPreference?.trim()) {
    errors.contactPreference = 'Select a contact preference.';
  }
  return errors;
}

export function validateFoundReport(values) {
  const errors = {};
  if (!values.itemName?.trim()) errors.itemName = 'Item name is required.';
  if (!values.category?.trim()) errors.category = 'Select an item category.';
  if (!values.description?.trim() || values.description.trim().length < 10) {
    errors.description = 'Provide at least 10 characters describing the found item.';
  }
  if (!values.foundLocation?.trim()) errors.foundLocation = 'Found location is required.';
  if (!values.dateFound) errors.dateFound = 'Date found is required.';
  if (!values.timeFound) errors.timeFound = 'Approximate time found is required.';
  if (!values.condition?.trim()) errors.condition = 'Select item condition.';
  if (!values.storageLocation?.trim()) {
    errors.storageLocation = 'Current storage or collection location is required.';
  }
  if (!values.confidentialDetails?.trim() || values.confidentialDetails.trim().length < 8) {
    errors.confidentialDetails =
      'Provide confidential identifying characteristics (minimum 8 characters) for ownership verification.';
  }
  return errors;
}
