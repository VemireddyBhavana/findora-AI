import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, ShieldAlert, Sparkles } from 'lucide-react';
import PublicLayout from '../layouts/PublicLayout';
import Card from '../components/Card';
import Input from '../components/Input';
import Button from '../components/Button';
import Badge from '../components/Badge';
import { useAuthPreview } from '../context/AuthPreviewContext';
import { useToast } from '../context/ToastContext';
import { validateEmail } from '../utils/validation';

export default function LoginPage() {
  const navigate = useNavigate();
  const { enterUiPreview } = useAuthPreview();
  const { addToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [errors, setErrors] = useState({});

  const handleSubmit = (e) => {
    e.preventDefault();
    const nextErrors = {};
    const emailErr = validateEmail(email);
    if (emailErr) nextErrors.email = emailErr;
    if (!password || password.length < 6) {
      nextErrors.password = 'Password must be at least 6 characters.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    addToast({
      type: 'warning',
      title: 'Authentication Backend Pending (Phase 3)',
      message:
        'Client-side validation passed. Real authentication will be enabled in Phase 3—no session token was issued.',
    });
  };

  const handleUiPreview = () => {
    enterUiPreview();
    addToast({
      type: 'info',
      title: 'UI Preview Mode Active',
      message:
        'Navigating workspace UI in unauthenticated preview mode (no backend privileges).',
    });
    navigate('/app/overview');
  };

  return (
    <PublicLayout>
      <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-12 sm:px-6">
        <div className="mb-6 text-center">
          <Badge variant="warning">Pending Backend — Phase 3 Auth</Badge>
          <h1 className="mt-3 text-2xl font-bold text-[#0F172A]">
            Sign in to Findora AI
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Access your lost &amp; found reports, matches, and verification requests.
          </p>
        </div>

        <Card>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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

            <Button type="submit" variant="primary" className="w-full">
              Sign In
            </Button>
          </form>

          <div className="mt-6 border-t border-[#E2E8F0] pt-5">
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-800">
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Backend authentication is scheduled for Phase 3. Passwords are
                  never stored in localStorage, and UI preview grants no protected
                  resource access.
                </span>
              </div>
            </div>

            <Button
              type="button"
              variant="outline"
              icon={Sparkles}
              onClick={handleUiPreview}
              className="mt-3 w-full"
            >
              Open Workspace (UI Preview Only)
            </Button>
          </div>
        </Card>
      </div>
    </PublicLayout>
  );
}
