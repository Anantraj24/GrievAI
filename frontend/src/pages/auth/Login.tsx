import React, { useState, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Eye, EyeOff, GraduationCap, ShieldCheck, Scale } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { UserRole } from '../../types';
import { api } from '../../api/api';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass } from '../../components/ui/FormControls';
import { Modal } from '../../components/common/Modal';

const IS_DEMO_ENABLED =
  import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true';

const DEMO_ACCOUNTS: Record<
  UserRole,
  { email: string; password: string; label: string; description: string }
> = IS_DEMO_ENABLED
  ? {
      student: {
        email: 'student@example.com',
        password: 'password123',
        label: 'student',
        description: 'File complaints and track resolutions',
      },
      authority: {
        email: 'anindya.biswas@institution.edu',
        password: 'password123',
        label: 'authority',
        description: 'Triage department cases and respond',
      },
      admin: {
        email: 'admin@example.com',
        password: 'password123',
        label: 'admin',
        description: 'Monitor SLAs, clusters, and policies',
      },
    }
  : ({} as Record<UserRole, { email: string; password: string; label: string; description: string }>);

const Login: React.FC = () => {
  useDocumentTitle(
    'Sign in',
    'Sign in to the GrievAI institutional grievance registry.'
  );

  const { login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);

  const isLoginInProgress = useRef(false);

  const executeLogin = async (loginEmail: string, loginPass: string) => {
    if (isLoginInProgress.current) return;
    if (!loginEmail.trim() || !loginPass) {
      const msg = 'Enter both your institutional email and password.';
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setFormError('');
    isLoginInProgress.current = true;
    setIsSubmitting(true);

    try {
      const res = await api.post('/auth/login', {
        email: loginEmail.trim().toLowerCase(),
        password: loginPass,
      });

      const data = res.data;
      const returnedRole: UserRole = (data.role?.toLowerCase() as UserRole) || 'student';

      await login(data.access_token, returnedRole);
      toast.success(`Signed in to the ${returnedRole} portal.`);

      if (returnedRole === 'student') {
        navigate('/student/dashboard', { replace: true });
      } else if (returnedRole === 'authority') {
        navigate('/authority/dashboard', { replace: true });
      } else {
        navigate('/admin/dashboard', { replace: true });
      }
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.detail ||
        (err?.response?.status === 400
          ? 'Invalid email or password.'
          : 'Unable to reach the authentication server. Verify the backend is running and retry.');
      setFormError(errMsg);
      toast.error(errMsg);
    } finally {
      setIsSubmitting(false);
      isLoginInProgress.current = false;
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeLogin(email, password);
  };

  const handleQuickDemo = (role: UserRole) => {
    if (!IS_DEMO_ENABLED) return;
    const account = DEMO_ACCOUNTS[role];
    if (!account) return;
    setEmail(account.email);
    setPassword(account.password);
    executeLogin(account.email, account.password);
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = forgotEmail.trim() || email.trim();
    if (!target) {
      toast.error('Enter your institutional email address first.');
      return;
    }
    setForgotLoading(true);
    try {
      await api.post('/auth/forgot-password', { email: target });
    } catch {
      // Do not reveal account existence
    } finally {
      setForgotLoading(false);
      toast.success('If an active account matches that email, reset instructions have been queued.');
      setShowForgotModal(false);
      setForgotEmail('');
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col justify-center py-8 px-4 sm:px-6 lg:px-8">
      <main className="w-full max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Institutional Overview & Demo Access */}
        <section className="lg:col-span-5 flex flex-col gap-6 pt-2">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-control bg-student text-surface flex items-center justify-center shrink-0">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M5 7h14M5 12h9M5 17h14"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <circle cx="18" cy="12" r="2" fill="currentColor" />
              </svg>
            </div>
            <div>
              <span className="text-lg font-semibold text-ink tracking-tight block leading-tight">
                GrievAI
              </span>
              <span className="text-xs text-muted">Institutional Grievance Registry</span>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <h1 className="text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
              Formal complaint intake and case resolution
            </h1>
            <p className="text-sm text-muted leading-relaxed max-w-[48ch]">
              Submit campus, academic, facility, or financial grievances, track binding service-level
              deadlines, and maintain an immutable record of every departmental action.
            </p>
          </div>

          {IS_DEMO_ENABLED && (
            <div className="bg-surface border border-line rounded-panel p-4 flex flex-col gap-3">
              <div>
                <h2 className="text-sm font-semibold text-ink">Demo portal access</h2>
                <p className="text-xs text-muted mt-0.5">
                  Sign in directly using pre-seeded campus accounts.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2">
                {(Object.entries(DEMO_ACCOUNTS) as [UserRole, typeof DEMO_ACCOUNTS[UserRole]][]).map(
                  ([role, acc]) => {
                    const Icon =
                      role === 'student'
                        ? GraduationCap
                        : role === 'authority'
                          ? ShieldCheck
                          : Scale;
                    return (
                      <button
                        key={role}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleQuickDemo(role)}
                        aria-label={role}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-control border border-line bg-canvas hover:bg-subtle hover:border-line-strong text-left transition-colors disabled:opacity-50"
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className="w-4 h-4 text-student shrink-0" aria-hidden="true" />
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-ink capitalize">
                              {acc.label}
                            </span>
                            <span className="block text-xs text-muted truncate">{acc.description}</span>
                          </span>
                        </span>
                        <span className="text-xs font-medium text-student shrink-0">Sign in</span>
                      </button>
                    );
                  }
                )}
              </div>
            </div>
          )}
        </section>

        {/* Right: Sign-in Form */}
        <section className="lg:col-span-7 bg-surface border border-line rounded-panel p-6 sm:p-8">
          <div className="mb-6 pb-4 border-b border-line">
            <h2 className="text-xl font-semibold text-ink">Sign in to your account</h2>
            <p className="text-sm text-muted mt-1">
              Use your university email address and password to open your portal.
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              className="mb-5 p-3.5 rounded-control bg-status-danger-bg border border-status-danger-border text-xs font-medium text-status-danger"
            >
              {formError}
            </div>
          )}

          <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
            <FormField id="email" label="Institutional email" required>
              <input
                id="email"
                type="email"
                required
                disabled={isSubmitting}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. student@example.com"
                autoComplete="email"
                className={inputBaseClass}
              />
            </FormField>

            <FormField
              id="password"
              label="Password"
              required
              rightSlot={
                <button
                  type="button"
                  onClick={() => setShowForgotModal(true)}
                  className="text-xs font-medium text-student hover:underline"
                >
                  Forgot password?
                </button>
              }
            >
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  disabled={isSubmitting}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  className={`${inputBaseClass} pr-10`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink p-1.5 rounded-control"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Eye className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </FormField>

            <div className="pt-2">
              <Button
                type="submit"
                loading={isSubmitting}
                loadingLabel="Signing in..."
                className="w-full"
              >
                Sign In
              </Button>
            </div>
          </form>

          <div className="flex items-center justify-between text-sm text-muted pt-5 mt-6 border-t border-line">
            <span>New student user?</span>
            <Link to="/register" className="text-student font-medium hover:underline">
              Register here
            </Link>
          </div>
        </section>
      </main>

      <Modal
        isOpen={showForgotModal}
        onClose={() => {
          setShowForgotModal(false);
          setForgotEmail('');
        }}
        title="Reset password"
        subtitle="Enter your institutional email address to request a password reset."
        maxWidth="sm"
      >
        <form onSubmit={handleForgotPassword} className="flex flex-col gap-4">
          <FormField id="forgot-email" label="Institutional email" required>
            <input
              id="forgot-email"
              type="email"
              required
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder={email || 'you@institution.edu'}
              autoComplete="email"
              className={inputBaseClass}
            />
          </FormField>
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-line">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setShowForgotModal(false);
                setForgotEmail('');
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={forgotLoading} loadingLabel="Sending...">
              Send reset link
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Login;
