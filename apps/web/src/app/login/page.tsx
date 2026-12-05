'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { type LoginInput, loginSchema } from '@incidentiq/validation';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Loader2,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { BffClientError, bffLogin, bffLogout } from '@/lib/auth/client';
import { getSafeRedirectPath } from '@/lib/auth/redirects';
import type { SafeOrganization } from '@/lib/auth/types';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const reason = searchParams.get('reason');
  const nextPath = getSafeRedirectPath(searchParams.get('next'));

  const [serverError, setServerError] = useState<string | null>(null);
  const [orgChoices, setOrgChoices] = useState<SafeOrganization[] | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string>('');
  const [pendingCredentials, setPendingCredentials] = useState<{
    email: string;
    password: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  useEffect(() => {
    if (reason === 'expired') {
      void bffLogout().catch(() => undefined);
    }
  }, [reason]);

  async function onSubmitCredentials(values: LoginInput) {
    setServerError(null);

    try {
      const response = await bffLogin({
        email: values.email,
        password: values.password,
      });

      if ('requiresOrganizationSelection' in response) {
        setPendingCredentials({
          email: values.email,
          password: values.password,
        });
        setOrgChoices(response.organizations);
        setSelectedOrgId(response.organizations[0]?.id ?? '');
        return;
      }

      queryClient.clear();
      router.replace(nextPath);
      router.refresh();
    } catch (error) {
      if (error instanceof BffClientError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to sign in right now. Please try again.');
      }
    }
  }

  const [selectingOrg, setSelectingOrg] = useState(false);

  async function handleOrganizationSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingCredentials || !selectedOrgId) {
      return;
    }

    setServerError(null);
    setSelectingOrg(true);

    try {
      const response = await bffLogin({
        email: pendingCredentials.email,
        password: pendingCredentials.password,
        organizationId: selectedOrgId,
      });

      if ('requiresOrganizationSelection' in response) {
        setServerError('Please select a valid organization to continue.');
        return;
      }

      queryClient.clear();
      setPendingCredentials(null);
      router.replace(nextPath);
      router.refresh();
    } catch (error) {
      if (error instanceof BffClientError) {
        setServerError(error.message);
      } else {
        setServerError('Unable to complete organization selection.');
      }
    } finally {
      setSelectingOrg(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-200">
              <Zap className="h-5 w-5" />
            </div>
            <span className="text-2xl font-bold tracking-tight text-slate-900">
              IncidentIQ
            </span>
          </Link>
          <p className="mt-2 text-sm text-slate-600">
            Sign in to your tenant-isolated SRE workspace
          </p>
        </div>

        <Card className="shadow-md">
          <CardHeader>
            <CardTitle>
              {orgChoices ? 'Select Organization' : 'Sign In'}
            </CardTitle>
            <CardDescription>
              {orgChoices
                ? 'Your account belongs to multiple organizations. Choose the workspace context for this session.'
                : 'Enter your email and password to authenticate.'}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {reason === 'expired' && !serverError && !orgChoices && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Your 15-minute session expired or was revoked. Please sign in
                  again.
                </span>
              </div>
            )}

            {serverError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{serverError}</span>
              </div>
            )}

            {orgChoices ? (
              <form onSubmit={handleOrganizationSubmit} className="space-y-4">
                <div className="space-y-2.5">
                  {orgChoices.map((org) => (
                    <label
                      key={org.id}
                      className={`flex cursor-pointer items-center justify-between rounded-xl border p-3.5 transition ${
                        selectedOrgId === org.id
                          ? 'border-indigo-600 bg-indigo-50/50 ring-1 ring-indigo-600'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="organizationId"
                          value={org.id}
                          checked={selectedOrgId === org.id}
                          onChange={() => setSelectedOrgId(org.id)}
                          className="h-4 w-4 text-indigo-600 focus:ring-indigo-600"
                        />
                        <div>
                          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                            <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                            {org.name}
                          </div>
                          <div className="font-mono text-xs text-slate-500">
                            {org.slug} · {org.plan}
                          </div>
                        </div>
                      </div>
                      <Badge variant="secondary">{org.role}</Badge>
                    </label>
                  ))}
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setOrgChoices(null);
                      setPendingCredentials(null);
                      setServerError(null);
                    }}
                    disabled={selectingOrg}
                    className="gap-1.5"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </Button>
                  <Button
                    type="submit"
                    disabled={selectingOrg || !selectedOrgId}
                    className="flex-1 gap-2"
                  >
                    {selectingOrg && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Continue to Workspace
                  </Button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={handleSubmit(onSubmitCredentials)}
                className="space-y-4"
                noValidate
              >
                <div>
                  <label
                    htmlFor="email"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Work Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="sre.lead@company.com"
                    {...register('email')}
                    className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                  />
                  {errors.email && (
                    <p className="mt-1 text-xs text-red-600">
                      {errors.email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    {...register('password')}
                    className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                  />
                  {errors.password && (
                    <p className="mt-1 text-xs text-red-600">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full gap-2"
                >
                  {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Sign In
                </Button>
              </form>
            )}
          </CardContent>

          <CardFooter className="flex flex-col items-center gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <div>
              New to IncidentIQ?{' '}
              <Link
                href="/register"
                className="font-semibold text-indigo-600 hover:text-indigo-500"
              >
                Create an organization
              </Link>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Protected via HttpOnly SameSite=Lax server cookies</span>
            </div>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
        </div>
      }
    >
      <LoginFormContent />
    </Suspense>
  );
}
