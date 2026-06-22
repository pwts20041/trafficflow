import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { AcceptTermsForm } from './accept-terms-form';

export default async function AcceptTermsPage() {
  const session = await getSession();
  if (!session) {
    redirect('/login');
  }
  if (session.termsAccepted) {
    redirect('/dashboard');
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-primary-900 to-primary-800 p-4">
      <AcceptTermsForm />
    </div>
  );
}
