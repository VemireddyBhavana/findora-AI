import React, { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Bell, Cpu, Save } from 'lucide-react';
import Card from '../components/Card';
import Button from '../components/Button';
import StatusIndicator from '../components/StatusIndicator';
import { API_BASE_URL } from '../services/api';
import { useToast } from '../context/ToastContext';

export default function SettingsPage() {
  const { health, aiStatus } = useOutletContext();
  const { addToast } = useToast();
  const [prefs, setPrefs] = useState({
    matchAlerts: true,
    verificationAlerts: true,
    collectionAlerts: true,
  });

  const handleSave = (e) => {
    e.preventDefault();
    addToast({
      type: 'info',
      title: 'Browser Preferences Updated',
      message: 'All database match, verification, approval, and recovery alerts remain active in your Notification Centre.',
    });
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card
        title="System & Environment Diagnostics"
        subtitle="Read-only connection summary (API credentials stay strictly on the backend)"
      >
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <span className="font-medium text-[#0F172A]">Backend API Endpoint</span>
            <code className="font-mono text-[#4F46E5]">{API_BASE_URL || 'Same-Origin (/api)'}</code>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <span className="font-medium text-[#0F172A]">Database Health</span>
            <StatusIndicator
              status={health.connected ? 'connected' : 'error'}
              label={health.connected ? `Connected (${health.database})` : 'Unreachable'}
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <span className="inline-flex items-center gap-2 font-medium text-[#0F172A]">
              <Cpu className="h-4 w-4 text-[#6D28D9]" />
              Gemini AI Integration
            </span>
            <StatusIndicator
              status={aiStatus.operational ? 'connected' : 'pending'}
              label={
                aiStatus.operational
                  ? `Operational (${aiStatus.model || 'Gemini'})`
                  : 'Unavailable'
              }
            />
          </div>
        </div>
      </Card>

      <Card
        title="Notification Preferences"
        subtitle="Choose which recovery events trigger alerts"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {[
            { key: 'matchAlerts', label: 'New Potential AI Match Alerts' },
            { key: 'verificationAlerts', label: 'Ownership Verification Requests' },
            { key: 'collectionAlerts', label: 'Approval & QR Collection Readiness' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between rounded-xl border border-[#E2E8F0] px-4 py-3 text-sm"
            >
              <span className="inline-flex items-center gap-2 font-medium text-[#0F172A]">
                <Bell className="h-4 w-4 text-[#6D28D9]" />
                {item.label}
              </span>
              <input
                type="checkbox"
                checked={prefs[item.key]}
                onChange={(e) =>
                  setPrefs((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
                className="h-4 w-4 rounded border-[#E2E8F0] text-[#6D28D9]"
              />
            </label>
          ))}

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="primary" icon={Save}>
              Save Preferences
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
