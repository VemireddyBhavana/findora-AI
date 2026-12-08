import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, LogOut, Mail, Save, ShieldCheck, User } from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import Input from '../components/Input';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../services/api';

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, logout, updateProfile } = useAuth();
  const { addToast } = useToast();

  const [fullName, setFullName] = useState(user?.full_name || '');
  const [institutionName, setInstitutionName] = useState(user?.institution_name || '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setFullName(user?.full_name || '');
    setInstitutionName(user?.institution_name || '');
  }, [user]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!fullName.trim() || fullName.trim().length < 2) {
      addToast({
        type: 'error',
        title: 'Invalid Name',
        message: 'Full name must be at least 2 characters.',
      });
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        full_name: fullName.trim(),
        institution_name: institutionName.trim() || null,
      });
      addToast({
        type: 'success',
        title: 'Profile Updated',
        message: 'Your account profile was saved to the database.',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Update Failed',
        message: extractApiError(err),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card
        title="Authenticated User Profile"
        subtitle="Account details stored in SQLite and verified via JWT"
        action={
          <Badge variant={user?.role === 'admin' ? 'primary' : 'success'}>
            Role: {user?.role}
          </Badge>
        }
      >
        <form onSubmit={handleSave} className="space-y-5">
          <div className="grid gap-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-xs sm:grid-cols-2">
            <div className="flex items-center gap-2 text-[#0F172A]">
              <Mail className="h-4 w-4 text-[#6D28D9]" />
              <span>{user?.email}</span>
            </div>
            <div className="flex items-center gap-2 text-[#0F172A]">
              <ShieldCheck className="h-4 w-4 text-[#16A34A]" />
              <span>Account ID #{user?.id}</span>
            </div>
          </div>

          <Input
            label="Full Name"
            name="fullName"
            icon={User}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />

          <Input
            label="Institution Name"
            name="institutionName"
            icon={Building2}
            placeholder="Optional"
            value={institutionName}
            onChange={(e) => setInstitutionName(e.target.value)}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={LogOut}
              onClick={handleLogout}
            >
              Sign Out
            </Button>
            <Button type="submit" variant="primary" size="sm" icon={Save} loading={saving}>
              Save Profile Changes
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
