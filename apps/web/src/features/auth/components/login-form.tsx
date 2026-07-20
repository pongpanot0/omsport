'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  LoginSchema,
  type LoginInput,
} from '@repo/types';
import { useMutation } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, authApi } from '@/lib/api-client';
import { useAuthStore } from '@/stores/auth-store';

const DEMO_PERSONAS = [
  { role: 'Owner', email: 'demo@example.com' },
  { role: 'Admin', email: 'admin@example.com' },
  { role: 'Manager', email: 'manager@example.com' },
  { role: 'Staff', email: 'staff@example.com' },
] as const;

export function LoginForm() {
  const router = useRouter();
  const setSession = useAuthStore((s) => s.setSession);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(LoginSchema),
    defaultValues: {
      email: '',
      password: '',
      organizationSlug: '',
    },
  });

  const mutation = useMutation({
    mutationFn: authApi.login,
    onSuccess: (data) => {
      setSession(data);
      router.push('/dashboard');
    },
    onError: (error: unknown) => {
      if (error instanceof ApiError) {
        setFormError(error.message);
      } else {
        setFormError('Something went wrong. Please try again.');
      }
    },
  });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    const payload: LoginInput = {
      email: values.email,
      password: values.password,
    };
    if (values.organizationSlug?.trim()) {
      payload.organizationSlug = values.organizationSlug.trim();
    }
    mutation.mutate(payload);
  });

  return (
    <Card className="w-full max-w-md border-border/60 shadow-lg">
      <CardHeader className="space-y-1">
        <CardTitle className="text-2xl">Sign in</CardTitle>
        <CardDescription>
          Access your Business Operations workspace
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="mb-6 space-y-2 rounded-md border bg-muted/40 p-3">
          <p className="text-sm font-medium">Demo personas</p>
          <p className="text-xs text-muted-foreground">
            Select a seeded role to fill in its credentials. Authentication and
            authorization still run normally.
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            {DEMO_PERSONAS.map((persona) => (
              <Button
                key={persona.role}
                type="button"
                variant="outline"
                size="sm"
                disabled={mutation.isPending}
                onClick={() => {
                  setFormError(null);
                  setValue('email', persona.email, { shouldValidate: true });
                  setValue('password', 'Demo1234!', { shouldValidate: true });
                  setValue('organizationSlug', 'abc-distribution', {
                    shouldValidate: true,
                  });
                }}
              >
                {persona.role}
              </Button>
            ))}
          </div>
        </div>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="demo@example.com"
              {...register('email')}
            />
            {errors.email && (
              <p className="text-sm text-destructive">{errors.email.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="••••••••"
              {...register('password')}
            />
            {errors.password && (
              <p className="text-sm text-destructive">
                {errors.password.message}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="organizationSlug">
              Organization slug{' '}
              <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="organizationSlug"
              placeholder="abc-distribution"
              {...register('organizationSlug')}
            />
          </div>

          {formError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {formError}
            </div>
          )}

          <Button
            type="submit"
            className="w-full"
            disabled={mutation.isPending}
          >
            {mutation.isPending ? 'Signing in…' : 'Sign in'}
          </Button>

          <p className="text-center text-sm text-muted-foreground">
            New organization?{' '}
            <Link
              href="/register"
              className="font-medium text-primary hover:underline"
            >
              Create an account
            </Link>
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
