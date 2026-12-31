import { LogIn } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

const ERRORS: Record<string, string> = {
  denied: 'Your account does not have access to this dashboard. Ask its owner to add you.',
  failed: 'Could not sign you in. Please try again.',
  limited: 'Too many attempts. Try again in 15 minutes.',
};

export default function OidcSignIn() {
  const [params] = useSearchParams();
  const error = ERRORS[params.get('error') ?? ''];

  return (
    <div className="bg-mc-panel border border-mc-border rounded-lg p-6 space-y-4">
      {error && <p role="alert" className="text-red-400 text-sm">{error}</p>}
      <a href="/api/auth/oidc/login" className="btn-primary w-full justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mc-green">
        <LogIn size={14} /> Sign in with single sign-on
      </a>
    </div>
  );
}
