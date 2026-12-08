import React, { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Building2, Lock, Mail, User } from 'lucide-react';
import PublicLayout from '../layouts/PublicLayout';
import Card from '../components/Card';
import Input from '../components/Input';
import Button from '../components/Button';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../services/api';
import { validateEmail } from '../utils/validation';

export default function RegisterPage() {
  const navigate = useNavigate();
  const { isAuthenticated, register } = useAuth();
  const { addToast } = useToast();

  const [values, setValues] = useState({
    fullName: '',
    email: '',
    password: '',
    confirmPassword: '',
    institution: '',
  });
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    return <Navigate to="/app/overview" replace />;
  }

  const updateField = (field, value) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');
    const nextErrors = {};
    if (!values.fullName.trim() || values.fullName.trim().length < 2) {
      nextErrors.fullName = 'Full name is required (at least 2 characters).';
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

    setSubmitting(true);
    try {
      const user = await register({
        full_name: values.fullName.trim(),
        email: values.email.trim().toLowerCase(),
        password: values.password,
        institution_name: values.institution.trim() || null,
      });
      addToast({
        type: 'success',
        title: 'Account Created',
        message: `Welcome to Findora AI, ${user.full_name}!`,
      });
      navigate('/app/overview', { replace: true });
    } catch (err) {
      setApiError(extractApiError(err, 'Registration failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Create your Findora AI account
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Report lost or found belongings and track AI recovery investigations.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {apiError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#EF4444]"
              >
                {apiError}
              </div>
            )}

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

            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              className="w-full"
            >
              Create Account
            </Button>
          </form>

          <div className="mt-5 flex items-center justify-between text-xs text-[#64748B]">
            <span>Already have an account?</span>
            <Link to="/login" className="font-semibold text-[#6D28D9] hover:underline">
              Sign in instead
            </Link>
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}
