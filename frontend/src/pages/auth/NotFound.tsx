import React from 'react';
import { Link } from 'react-router-dom';
import { SearchX, ShieldAlert, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const NotFound: React.FC = () => {
  useDocumentTitle('Page not found');
  const { userRole } = useAuth();
  const defaultPath = userRole ? `/${userRole}/dashboard` : '/login';

  return (
    <main className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md w-full bg-surface border border-line rounded-panel p-8 flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-panel bg-subtle border border-line flex items-center justify-center text-muted">
          <SearchX className="w-6 h-6" aria-hidden="true" />
        </div>
        <div>
          <p className="font-mono text-sm font-medium text-muted">404</p>
          <h1 className="text-2xl font-semibold text-ink mt-1">Page not found</h1>
        </div>
        <p className="text-sm text-muted leading-relaxed">
          The grievance record or portal address you requested does not exist or has moved.
        </p>
        <Link
          to={defaultPath}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-control bg-student hover:bg-student-hover text-surface text-sm font-medium transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Return to portal</span>
        </Link>
      </div>
    </main>
  );
};

export const Unauthorized: React.FC = () => {
  useDocumentTitle('Access restricted');
  const { userRole } = useAuth();
  const defaultPath = userRole ? `/${userRole}/dashboard` : '/login';

  return (
    <main className="min-h-screen bg-canvas text-ink flex flex-col items-center justify-center p-6 text-center">
      <div className="max-w-md w-full bg-surface border border-line rounded-panel p-8 flex flex-col items-center gap-4">
        <div className="w-12 h-12 rounded-panel bg-status-danger-bg border border-status-danger-border flex items-center justify-center text-status-danger">
          <ShieldAlert className="w-6 h-6" aria-hidden="true" />
        </div>
        <div>
          <p className="font-mono text-sm font-medium text-status-danger">403</p>
          <h1 className="text-2xl font-semibold text-ink mt-1">Access restricted</h1>
        </div>
        <p className="text-sm text-muted leading-relaxed">
          Your current account role does not have clearance for this section of the registry.
        </p>
        <Link
          to={defaultPath}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-control bg-student hover:bg-student-hover text-surface text-sm font-medium transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Return to your dashboard</span>
        </Link>
      </div>
    </main>
  );
};
