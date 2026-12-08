import React from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BellRing,
  Camera,
  CheckCircle2,
  Cpu,
  FileSearch,
  Lock,
  QrCode,
  SearchCheck,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import PublicLayout from '../layouts/PublicLayout';
import Button from '../components/Button';
import Badge from '../components/Badge';

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Report an Item',
    description:
      'Submit structured details, location, timestamp, and optional photos for a lost or found belonging.',
    icon: FileSearch,
  },
  {
    step: '02',
    title: 'AI Investigates',
    description:
      'Vision, Context, and Matching agents extract traits and rank cross-matches with explainable reasoning.',
    icon: Cpu,
  },
  {
    step: '03',
    title: 'Verify Ownership',
    description:
      'Claimants answer confidential questions derived from non-public traits before human/admin review.',
    icon: ShieldCheck,
  },
  {
    step: '04',
    title: 'Recover Belongings',
    description:
      'Approved claims receive a single-use collection code and QR pass for verified, secure handover.',
    icon: QrCode,
  },
];

const FEATURE_CARDS = [
  {
    title: 'AI Image Intelligence',
    description:
      'Multimodal vision analysis extracts category, colour, brand, material, and distinguishing visual marks from uploaded photos.',
    icon: Camera,
  },
  {
    title: 'Intelligent Matching',
    description:
      'Weighted comparison across image (40%), description (30%), location (20%), and timestamp (10%) with clear explanations.',
    icon: Sparkles,
  },
  {
    title: 'Multi-Agent Collaboration',
    description:
      'Seven specialized agents coordinate under a Master Orchestrator with transparent, auditable execution timelines.',
    icon: Activity,
  },
  {
    title: 'Secure Ownership Verification',
    description:
      'Confidential identifying details remain hidden from public listings and power dynamic verification questions.',
    icon: Lock,
  },
  {
    title: 'Automatic Notifications',
    description:
      'Timely alerts notify owners and finders about candidate matches, verification updates, and collection readiness.',
    icon: BellRing,
  },
  {
    title: 'Secure Recovery',
    description:
      'Admin-reviewed approvals issue single-use collection codes and QR verification tokens to prevent fraudulent pickup.',
    icon: CheckCircle2,
  },
];

export default function LandingPage() {
  return (
    <PublicLayout>
      {/* Hero Section */}
      <section id="home" className="border-b border-[#E2E8F0] bg-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          <div className="lg:col-span-7">
            <Badge variant="primary" className="mb-4">
              <SearchCheck className="h-3.5 w-3.5" />
              Findora AI — The Lost &amp; Found Detective
            </Badge>

            <h1 className="text-3xl font-extrabold tracking-tight text-[#0F172A] sm:text-4xl lg:text-5xl">
              You lose it.{' '}
              <span className="text-[#6D28D9]">AI finds it.</span>
            </h1>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-[#64748B] sm:text-lg">
              Findora AI intelligently connects lost and found belongings using
              image recognition, contextual matching, and collaborative AI agents.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <Link to="/app/report-lost">
                <Button variant="primary" size="lg" icon={FileSearch}>
                  Report Lost Item
                </Button>
              </Link>
              <Link to="/app/report-found">
                <Button variant="outline" size="lg" icon={ArrowRight}>
                  Report Found Item
                </Button>
              </Link>
            </div>

            <p className="mt-5 text-xs font-medium text-[#64748B]">
              Tagline: <span className="text-[#0F172A]">&ldquo;You lose it. AI finds it.&rdquo;</span>{' '}
              • Designed for campuses, public venues, and large events.
            </p>
          </div>

          {/* Original SVG Hero Illustration */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 shadow-sm">
              <svg
                viewBox="0 0 420 320"
                className="h-auto w-full"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                role="img"
                aria-label="Diagram showing Findora AI agents connecting a lost report and a found report through verification"
              >
                {/* Background subtle grid */}
                <rect x="8" y="8" width="404" height="304" rx="20" fill="#FFFFFF" stroke="#E2E8F0" />

                {/* Lost Item Node */}
                <rect x="28" y="42" width="142" height="86" rx="14" fill="#FFFBEB" stroke="#FDE68A" />
                <circle cx="52" cy="68" r="10" fill="#F59E0B" opacity="0.2" />
                <circle cx="52" cy="68" r="4.5" fill="#F59E0B" />
                <text x="70" y="72" fill="#0F172A" fontSize="12" fontWeight="700">
                  Lost Report
                </text>
                <rect x="42" y="88" width="110" height="8" rx="4" fill="#FDE68A" />
                <rect x="42" y="103" width="76" height="8" rx="4" fill="#FEF3C7" />

                {/* Found Item Node */}
                <rect x="250" y="42" width="142" height="86" rx="14" fill="#ECFDF5" stroke="#A7F3D0" />
                <circle cx="274" cy="68" r="10" fill="#16A34A" opacity="0.2" />
                <circle cx="274" cy="68" r="4.5" fill="#16A34A" />
                <text x="292" y="72" fill="#0F172A" fontSize="12" fontWeight="700">
                  Found Report
                </text>
                <rect x="264" y="88" width="110" height="8" rx="4" fill="#A7F3D0" />
                <rect x="264" y="103" width="84" height="8" rx="4" fill="#D1FAE5" />

                {/* Connecting Paths to AI Core */}
                <path
                  d="M170 85 C195 85, 195 152, 210 152"
                  stroke="#6D28D9"
                  strokeWidth="2.5"
                  strokeDasharray="4 4"
                />
                <path
                  d="M250 85 C225 85, 225 152, 210 152"
                  stroke="#4F46E5"
                  strokeWidth="2.5"
                  strokeDasharray="4 4"
                />

                {/* Central Multi-Agent Core */}
                <rect x="104" y="148" width="212" height="68" rx="16" fill="#6D28D9" />
                <circle cx="132" cy="182" r="14" fill="#8B5CF6" />
                <path
                  d="M132 173 L134.4 179.6 L141 182 L134.4 184.4 L132 191 L129.6 184.4 L123 182 L129.6 179.6 Z"
                  fill="#FFFFFF"
                />
                <text x="156" y="178" fill="#FFFFFF" fontSize="12" fontWeight="700">
                  Findora AI Core
                </text>
                <text x="156" y="196" fill="#EDE9FE" fontSize="10">
                  Vision • Context • Matching
                </text>

                {/* Path down to Verified Recovery */}
                <line x1="210" y1="216" x2="210" y2="242" stroke="#16A34A" strokeWidth="2.5" />

                {/* Verified Handover Bar */}
                <rect x="66" y="242" width="288" height="48" rx="12" fill="#F8FAFC" stroke="#E2E8F0" />
                <circle cx="92" cy="266" r="10" fill="#16A34A" />
                <path
                  d="M87.5 266 L90.5 269 L96.5 263"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text x="112" y="263" fill="#0F172A" fontSize="11.5" fontWeight="700">
                  Confidential Verification &amp; QR Handover
                </text>
                <text x="112" y="278" fill="#64748B" fontSize="10">
                  Human-approved claim • Single-use pickup code
                </text>
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
            How It Works
          </p>
          <h2 className="mt-2 text-2xl font-bold text-[#0F172A] sm:text-3xl">
            Four transparent steps from report to recovery
          </h2>
          <p className="mt-2 text-sm text-[#64748B]">
            Every match is explainable and ownership is verified before handover.
          </p>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {WORKFLOW_STEPS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.step}
                className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-[#6D28D9]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="text-xs font-bold text-slate-400">
                    STEP {item.step}
                  </span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-[#0F172A]">
                  {item.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Feature Cards */}
      <section id="features" className="border-y border-[#E2E8F0] bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#4F46E5]">
              Platform Capabilities
            </p>
            <h2 className="mt-2 text-2xl font-bold text-[#0F172A] sm:text-3xl">
              Built for accuracy, privacy, and trust
            </h2>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_CARDS.map((feature) => {
              const Icon = feature.icon;
              return (
                <div
                  key={feature.title}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-6 transition hover:bg-white hover:shadow-sm"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-semibold text-[#0F172A]">
                    {feature.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                    {feature.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Seven-Agent Architecture & Security Section */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
                Seven-Agent Pipeline &amp; Privacy Guardrails
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#0F172A] sm:text-2xl">
                Coordinated agents with human approval &amp; zero-leak design
              </h2>
            </div>
            <Badge variant="success">All 7 Agents Operational</Badge>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            {[
              ['1. Orchestrator Agent', 'Automates background investigations, caching & recovery logs.'],
              ['2. Vision Analysis Agent', 'Multimodal Gemini inspection of item photos (no facial recognition).'],
              ['3. Context Analysis Agent', 'Semantic text normalization + Haversine map & time checks.'],
              ['4. Matching Agent', 'Weighted 40/30/20/10 scoring with transparent missing-evidence weights.'],
              ['5. Notification Agent', 'Real-time deduplicated SQLite alerts for matches & claims.'],
              ['6. Ownership Verification Agent', 'Dynamic confidential Q&A grounded in hidden finder notes.'],
              ['7. Recovery Coordination Agent', '256-bit SHA-256 hashed single-use QR handover passes.'],
              ['Strict Privacy Guarantee', 'Confidential details, expected answers & private locations stay off public routes.'],
            ].map(([title, desc]) => (
              <div key={title} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <p className="font-bold text-[#0F172A]">{title}</p>
                <p className="mt-1 leading-relaxed text-[#64748B]">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-8 shadow-sm sm:p-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
                About Findora AI
              </p>
              <h2 className="mt-2 text-2xl font-bold text-[#0F172A]">
                Intelligent recovery powered by collaborative AI agents.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#64748B]">
                Findora AI replaces manual campus spreadsheets and unindexed photo bins
                with structured multimodal understanding, confidential ownership checks,
                and single-use QR handover verification—while keeping human administrators
                in control of final claim approvals.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/app/overview">
                <Button variant="primary" size="lg" icon={ArrowRight}>
                  Open Workspace
                </Button>
              </Link>
              <Link to="/app/investigation">
                <Button variant="outline" size="lg" icon={Activity}>
                  View Agent Architecture
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
