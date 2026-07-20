import { ThemeToggle } from '@/components/theme-toggle';
import { RegisterForm } from '@/features/auth/components/register-form';

export default function RegisterPage() {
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
          Start your workspace
        </h1>
      </div>
      <RegisterForm />
    </div>
  );
}
