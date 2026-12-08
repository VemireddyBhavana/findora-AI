import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Lock, Mail, Sparkles, User } from 'lucide-react';
import PublicLayout from '../layouts/PublicLayout';
import Card from '../components/Card';
import Input from '../components/Input';
import Button from '../components/Button';
import Badge from '../components/Badge';
import { useAuthPreview } from '../context/AuthPreviewContext';
import { useToast } from '../context/ToastContext';
import { validateEmail } from '../utils/validation';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { enterUiPreview } = useAuthPreview();
  const { addToast } = useToast();

  const [values, setValues] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    institution: '',
  });
  const [errors, setErrors] = useState({});

  const updateField = (field, value) => {
    setValues((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};
    if (!values.fullName.trim() || values.fullName.trim().length < 2) {
      nextErrors.fullName = 'Full name is required.';
    }
    const emailErr = validateEmail(values.email);
    if (emailErr) nextErrors.email = emailErr;
    if (!values.password || values.password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }
    if (values.confirmPassword !== values.password) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    addToast({
      type: 'warning',
      title: 'Registration Backend Pending (Phase 3)',
      message:
        'Form validation passed. Account creation will be persisted in Phase 3 (`POST /api/auth/register`).',
    });
  };

  const handleUiPreview = () => {
    enterUiPreview();
    navigate('/app/overview');
  };

  return (
    <PublicLayout>
      <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6">
        <div className="mb-6 text-center">
          <Badge variant="warning">Pending Backend — Phase 3 Auth</Badge>
          <h1 className="mt-3 text-2xl font-bold text-[#0F172A]">
            Create your Findora AI account
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Report lost or found belongings and track AI recovery investigations.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              label="Full Name"
              name="fullName"
              placeholder="Enter your full name"
              icon={User}
              value={values.fullName}
              onChange={(e) => updateField('fullName', e.target.value)}
              error={errors.fullName}
              required
            />

            <Input
              label="Email Address"
              name="email"
              type="email"
              placeholder="you@institution.edu"
              icon={Mail}
              value={values.email}
              onChange={(e) => updateField('email', e.target.value)}
              error={errors.email}
              required
            />

            <Input
              label="Password"
              name="password"
              type="password"
              placeholder="Minimum 8 characters"
              icon={Lock}
              value={values.password}
              onChange={(e) => updateField('password', e.target.value)}
              error={errors.password}
              required
            />

            <Input
              label="Confirm Password"
              name="confirmPassword"
              type="password"
              placeholder="Re-enter password"
              icon={Lock}
              value={values.confirmPassword}
              onChange={(e) => updateField('confirmPassword', e.target.value)}
              error={errors.confirmPassword}
              required
            />

            <Input
              label="Institution Name"
              name="institution"
              placeholder="Optional"
              icon={Building2}
              value={values.institution}
              onChange={(e) => updateField('institution', e.target.value)}
            />

            <Button type="submit" variant="primary" className="w-full">
              Create Account
            </Button>
          </form>

          <div className="mt-5 flex items-center justify-between text-xs text-[#64748B]">
            <span>Already have an account?</span>
            <Link to="/login" className="font-semibold text-[#6D28D9] hover:underline">
              Sign in instead
            </Link>
          </div>

          <div className="mt-5 border-t border-[#E2E8F0] pt-4">
            <Button
              type="button"
              variant="outline"
              icon={Sparkles}
              onClick={handleUiPreview}
              className="w-full"
            >
              Open Workspace (UI Preview Only)
            </Button>
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}
