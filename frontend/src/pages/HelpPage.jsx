import React from 'react';
import { HelpCircle, Lock, QrCode, Sparkles } from 'lucide-react';
import Card from '../components/Card';

const FAQS = [
  {
    icon: Sparkles,
    q: 'How does Findora AI match lost and found items?',
    a: 'MatchingAgent compares candidate reports across image similarity (40%), description similarity (30%), location proximity (20%), and timestamp plausibility (10%), adjusting weights when no photo is provided.',
  },
  {
    icon: Lock,
    q: 'Why are confidential found-item details hidden from public listings?',
    a: 'Hidden marks, inner linings, and non-public traits are reserved for VerificationAgent so fraudulent claimants cannot copy public descriptions to claim someone else’s item.',
  },
  {
    icon: QrCode,
    q: 'How does QR code item collection work?',
    a: 'After a claimant passes ownership verification and an administrator approves the claim, RecoveryAgent issues a single-use collection code and QR pass validated at the security desk.',
  },
];

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Card
        title="Findora AI User Guide"
        subtitle="Frequently asked questions and security workflow overview"
      >
        <div className="space-y-4">
          {FAQS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.q}
                className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-5"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-[#6D28D9]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#0F172A]">{item.q}</h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#64748B]">
                      {item.a}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="Need Desk Assistance?" subtitle="Platform workflow status">
        <div className="flex items-start gap-3 text-xs text-[#64748B]">
          <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#4F46E5]" />
          <p>
            Findora AI coordinates real SQLite storage, automated seven-agent Gemini investigations, confidential ownership challenges, human review queues, and single-use QR handovers end to end. Check AI Investigation or Ask Findora Detective if you need help tracking a report.
          </p>
        </div>
      </Card>
    </div>
  );
}
