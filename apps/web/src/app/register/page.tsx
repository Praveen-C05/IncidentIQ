'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { type RegisterInput, registerSchema } from '@incidentiq/validation';
import { AlertCircle, Loader2, ShieldCheck, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { BffClientError, bffRegister } from '@/lib/auth/client';

export default function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: '',
      organizationName: '',
      email: '',
      password: '',
    },
  });

  async function onSubmit(values: RegisterInput) {
    setServerError(null);

    try {
      await bffRegister(values);
      queryClient.clear();
      router.replace('/dashboard');
      router.refresh();
    } catch (error) {
      if (error instanceof BffClientError) {
        if (error.fields && error.fields.length > 0) {
          for (const field of error.fields) {
            if (
              field.path === 'email' ||
              field.path === 'password' ||
              field.path === 'fullName' ||
              field.path === 'organizationName'
            ) {
              setError(field.path, { message: field.message });
            }
          }
        }
        setServerError(error.message);
      } else {
        setServerError('Unable to complete registration. Please try again.');
      }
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
            Create your account and isolated tenant organization
          </p>
        </div>

        <Card className="shadow-md">
          <CardHeader>
            <CardTitle>Create Organization</CardTitle>
            <CardDescription>
              You will be provisioned as the Organization Owner within an isolated PostgreSQL tenant.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            {serverError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                <span>{serverError}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit(onSubmit)}
              className="space-y-4"
              noValidate
            >
              <div>
                <label
                  htmlFor="fullName"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="fullName"
                  type="text"
                  autoComplete="name"
                  placeholder="Praveen P"
                  {...register('fullName')}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="organizationName"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Organization Name
                </label>
                <input
                  id="organizationName"
                  type="text"
                  autoComplete="organization"
                  placeholder="Acme Reliability"
                  {...register('organizationName')}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
                {errors.organizationName && (
                  <p className="mt-1 text-xs text-red-600">
                    {errors.organizationName.message}
                  </p>
                )}
              </div>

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
                  autoComplete="new-password"
                  placeholder="••••••••"
                  {...register('password')}
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-1 focus:ring-indigo-600"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Minimum 8 characters, at least 1 uppercase letter and 1 number.
                </p>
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
                Create Account & Workspace
              </Button>
            </form>
          </CardContent>

          <CardFooter className="flex flex-col items-center gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
            <div>
              Already have an account?{' '}
              <Link
                href="/login"
                className="font-semibold text-indigo-600 hover:text-indigo-500"
              >
                Sign in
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
