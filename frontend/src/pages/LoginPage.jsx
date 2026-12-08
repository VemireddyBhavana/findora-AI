import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Lock, Mail } from 'lucide-react';
import PublicLayout from '../layouts/PublicLayout';
import Card from '../components/Card';
import Input from '../components/Input';
import Button from '../components/Button';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { extractApiError } from '../services/api';
import { validateEmail } from '../utils/validation';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, login } = useAuth();
  const { addToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState({});
  const [apiError, setApiError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (isAuthenticated) {
    const dest = location.state?.from?.pathname || '/app/overview';
    return <Navigate to={dest} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setApiError('');
    const nextErrors = {};
    const emailErr = validateEmail(email);
    if (emailErr) nextErrors.email = emailErr;
    if (!password) {
      nextErrors.password = 'Password is required.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const loggedInUser = await login({
        email: email.trim().toLowerCase(),
        password,
      });
      addToast({
        type: 'success',
        title: 'Signed In',
        message: `Welcome back, ${loggedInUser.full_name}.`,
      });
      const dest = location.state?.from?.pathname || '/app/overview';
      navigate(dest, { replace: true });
    } catch (err) {
      const msg = extractApiError(err, 'Invalid email or password.');
      setApiError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6">
        <div className="mb-6 text-center">
          <h1 className="text-2xl font-bold text-[#0F172A]">
            Sign in to Findora AI
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Access your lost &amp; found reports, matches, and verification requests.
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
              label="Email Address"
              name="email"
              type="email"
              placeholder="you@institution.edu"
              icon={Mail}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              error={errors.email}
              required
            />

            <Input
              label="Password"
              name="password"
              type="password"
              placeholder="Enter your password"
              icon={Lock}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={errors.password}
              required
            />

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 text-[#64748B]">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-[#E2E8F0] text-[#6D28D9] focus:ring-[#8B5CF6]"
                />
                Remember me
              </label>
              <Link
                to="/register"
                className="font-semibold text-[#6D28D9] hover:underline"
              >
                Create account
              </Link>
            </div>

            <Button
              type="submit"
              variant="primary"
              loading={submitting}
              className="w-full"
            >
              Sign In
            </Button>
          </form>
        </Card>
      </div>
    </PublicLayout>
  );
}
