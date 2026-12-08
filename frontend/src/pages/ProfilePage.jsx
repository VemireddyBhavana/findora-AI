import React from 'react';
import { Link } from 'react-router-dom';
import { LogIn, LogOut, ShieldAlert, UserCircle } from 'lucide-react';
import Card from '../components/Card';
import Badge from '../components/Badge';
import Button from '../components/Button';
import { useAuthPreview } from '../context/AuthPreviewContext';

export default function ProfilePage() {
  const { isUiPreview, enterUiPreview, exitUiPreview } = useAuthPreview();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card
        title="User Profile"
        subtitle="Authentication & session status"
        action={
          <Badge variant="warning">
            {isUiPreview ? 'UI Preview (Unauthenticated)' : 'Unauthenticated'}
          </Badge>
        }
      >
        <div className="space-y-5">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-[#6D28D9]">
              <UserCircle className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#0F172A]">
                No Authenticated User Session
              </h2>
              <p className="text-xs text-[#64748B]">
                Real user registration, login, and profile data will load from
                Phase 3 authentication APIs.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
            <div className="flex items-start gap-2">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
              <span>
                UI Preview Mode only lets you inspect frontend layouts. It does not
                create an account, issue tokens, or grant backend privileges.
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/login">
              <Button variant="primary" size="sm" icon={LogIn}>
                Go to Login
              </Button>
            </Link>
            {isUiPreview ? (
              <Button
                variant="outline"
                size="sm"
                icon={LogOut}
                onClick={exitUiPreview}
              >
                Exit UI Preview Mode
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={enterUiPreview}
              >
                Enable UI Preview Flag
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}
