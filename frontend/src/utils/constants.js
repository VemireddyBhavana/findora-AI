export const ITEM_CATEGORIES = [
  'Electronics',
  'Wallets',
  'ID Cards',
  'Keys',
  'Bags',
  'Books',
  'Jewellery',
  'Accessories',
  'Clothing',
  'Other',
];

export const ITEM_CONDITIONS = [
  'Like New',
  'Good',
  'Fair / Minor Wear',
  'Damaged',
  'Needs Inspection',
];

export const CONTACT_PREFERENCES = [
  'In-App Notification',
  'Email & In-App Notification',
  'Campus Security Desk Pickup',
];

export const REPORT_STATUSES = [
  'Reported',
  'Under Investigation',
  'Potential Match Found',
  'Verification Pending',
  'Approved',
  'Ready for Collection',
  'Recovered',
  'Closed',
];

export const MATCH_SCORING_WEIGHTS = [
  { key: 'image', label: 'Image Similarity', weight: 40, color: '#6D28D9' },
  { key: 'description', label: 'Description Similarity', weight: 30, color: '#4F46E5' },
  { key: 'location', label: 'Location Similarity', weight: 20, color: '#8B5CF6' },
  { key: 'time', label: 'Timestamp Similarity', weight: 10, color: '#0EA5E9' },
];

export const AGENT_PIPELINE_DEFINITIONS = [
  {
    id: 'orchestrator',
    name: 'Master Orchestrator',
    role: 'Workflow Coordinator',
    responsibility:
      'Coordinates the investigation pipeline across specialized agents, manages state transitions, and records real execution logs.',
    status: 'Idle',
    duration: '—',
    latestAction: 'Awaiting investigation trigger',
    outputSummary: 'No active case running in Phase 2 UI.',
  },
  {
    id: 'vision',
    name: 'Vision Agent',
    role: 'Multimodal Image Analyst',
    responsibility:
      'Extracts category, primary colour, visible brand, material, and distinguishing visual traits via Gemini multimodal API.',
    status: 'Idle',
    duration: '—',
    latestAction: 'Awaiting uploaded item imagery',
    outputSummary: 'Pending Phase 3 Gemini integration.',
  },
  {
    id: 'context',
    name: 'Context Agent',
    role: 'Spatio-Temporal Analyst',
    responsibility:
      'Normalizes descriptions, venue locations, and event timestamps while isolating confidential owner traits.',
    status: 'Idle',
    duration: '—',
    latestAction: 'Awaiting report context',
    outputSummary: 'Pending Phase 3 report ingestion.',
  },
  {
    id: 'matching',
    name: 'Matching Agent',
    role: 'Cross-Item Ranker',
    responsibility:
      'Scores candidate pairs using weighted image (40%), description (30%), location (20%), and time (10%) signals.',
    status: 'Idle',
    duration: '—',
    latestAction: 'Awaiting extracted item features',
    outputSummary: 'Pending Phase 4 matching pipeline.',
  },
  {
    id: 'notification',
    name: 'Notification Agent',
    role: 'Alert Coordinator',
    responsibility:
      'Generates match alerts, verification requests, approval updates, and collection readiness notifications.',
    status: 'Idle',
    duration: '—',
    latestAction: 'Awaiting match or claim events',
    outputSummary: 'Pending Phase 3 event triggers.',
  },
  {
    id: 'verification',
    name: 'Verification Agent',
    role: 'Ownership & Fraud Specialist',
    responsibility:
      'Generates non-public ownership questions from confidential traits and evaluates claimant responses without auto-approving.',
    status: 'Idle',
    duration: '—',
    latestAction: 'Awaiting verification request',
    outputSummary: 'Pending Phase 3/4 verification engine.',
  },
  {
    id: 'recovery',
    name: 'Recovery Agent',
    role: 'Secure Handover Coordinator',
    responsibility:
      'Issues single-use collection codes and QR payloads after admin approval and confirms custody transfer.',
    status: 'Idle',
    duration: '—',
    latestAction: 'Awaiting approved claim',
    outputSummary: 'Pending Phase 3 handover module.',
  },
];

export const SUGGESTED_CHAT_PROMPTS = [
  'Show my potential matches.',
  'What is my investigation status?',
  'How can I verify ownership?',
  'What is my claim status?',
  'How do I recover my item?',
  'Show my lost item reports.',
];
