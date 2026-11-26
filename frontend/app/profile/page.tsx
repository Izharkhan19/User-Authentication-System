'use client';

import Link from 'next/link';
import { useCurrentUser } from '../../lib/use-current-user';

export default function Profile() {
  const { user, loading } = useCurrentUser();

  if (loading && !user) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Loading profile...
        </p>
      </main>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
          Profile
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Your authenticated account details.
        </p>

        <dl className="mt-6 space-y-3 text-sm">
          <div className="flex justify-between gap-4 border-b border-zinc-100 pb-2 dark:border-zinc-800">
            <dt className="text-zinc-500 dark:text-zinc-400">Name</dt>
            <dd className="font-medium text-zinc-900 dark:text-zinc-100">
              {user.name}
            </dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-zinc-100 pb-2 dark:border-zinc-800">
            <dt className="text-zinc-500 dark:text-zinc-400">Email</dt>
            <dd className="font-medium text-zinc-900 dark:text-zinc-100">
              {user.email}
            </dd>
          </div>
          <div className="flex justify-between gap-4 border-b border-zinc-100 pb-2 dark:border-zinc-800">
            <dt className="text-zinc-500 dark:text-zinc-400">User ID</dt>
            <dd className="font-mono text-xs text-zinc-700 dark:text-zinc-300">
              {user.id}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-zinc-500 dark:text-zinc-400">Joined</dt>
            <dd className="font-medium text-zinc-900 dark:text-zinc-100">
              {new Date(user.createdAt).toLocaleDateString()}
            </dd>
          </div>
        </dl>

        <div className="mt-6">
          <Link
            href="/dashboard"
            className="block w-full rounded-lg bg-zinc-900 px-4 py-2.5 text-center text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    </main>
  );
}
