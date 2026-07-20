import { ThemeToggle } from '@/components/theme-toggle';
import { LoginForm } from '@/features/auth/components/login-form';

export default function LoginPage() {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-background via-background to-muted/40 p-6">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>
      <div className="mb-8 text-center">
        <p className="text-sm font-medium uppercase tracking-widest text-primary">
          Business Ops
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">
          Operations Platform
        </h1>
      </div>
      <LoginForm />
    </div>
  );
}
