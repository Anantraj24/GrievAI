import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../api/api';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass } from '../../components/ui/FormControls';

const Register: React.FC = () => {
  useDocumentTitle(
    'Student registration',
    'Create a student account in the GrievAI institutional grievance registry.'
  );

  const { login } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      setFormError('Complete your full name, email address, and password.');
      return;
    }
    if (password.length < 8) {
      setFormError('Password must be at least 8 characters long.');
      return;
    }

    setFormError('');
    setIsSubmitting(true);
    try {
      await api.post('/auth/register', {
        email: email.trim(),
        full_name: name.trim(),
        password,
      });

      const loginRes = await api.post('/auth/login', {
        email: email.trim(),
        password,
      });

      await login(loginRes.data.access_token, 'student');
      toast.success(`Account created. Signed in as ${name.trim()}.`);
      navigate('/student/dashboard');
    } catch (err: any) {
      const errMsg =
        err?.response?.data?.detail ||
        'Registration could not be completed. Verify your details and try again.';
      setFormError(typeof errMsg === 'string' ? errMsg : 'Registration failed.');
      toast.error(typeof errMsg === 'string' ? errMsg : 'Registration failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col justify-center py-8 px-4 sm:px-6">
      <main className="w-full max-w-md mx-auto bg-surface border border-line rounded-panel p-6 sm:p-8 flex flex-col gap-6">
        <div className="flex flex-col gap-1 border-b border-line pb-4">
          <Link to="/login" className="text-xs font-medium text-student hover:underline mb-1 w-fit">
            Back to sign in
          </Link>
          <h1 className="text-2xl font-semibold text-ink tracking-tight">Student Registration</h1>
          <p className="text-sm text-muted">
            Create an institutional account to file and track grievances.
          </p>
        </div>

        {formError && (
          <div
            role="alert"
            className="p-3.5 rounded-control bg-status-danger-bg border border-status-danger-border text-xs font-medium text-status-danger"
          >
            {formError}
          </div>
        )}

        <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
          <FormField id="reg-name" label="Full name" required>
            <input
              id="reg-name"
              type="text"
              required
              disabled={isSubmitting}
              placeholder="e.g. ANANT RAJ"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>

          <FormField
            id="reg-student-id"
            label="Student ID / Roll number"
            hint="Optional — used on printed case records."
          >
            <input
              id="reg-student-id"
              type="text"
              disabled={isSubmitting}
              placeholder="e.g. 241001020020"
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className={`${inputBaseClass} font-mono`}
            />
          </FormField>

          <FormField id="reg-email" label="Institutional email" required>
            <input
              id="reg-email"
              type="email"
              required
              disabled={isSubmitting}
              placeholder="student@example.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={inputBaseClass}
            />
          </FormField>

          <FormField
            id="reg-password"
            label="Password"
            hint="Use at least 8 characters."
            required
          >
            <div className="relative">
              <input
                id="reg-password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                disabled={isSubmitting}
                placeholder="••••••••"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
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

          <Button
            type="submit"
            loading={isSubmitting}
            loadingLabel="Creating account..."
            className="w-full mt-1"
          >
            Create Account & Sign In
          </Button>
        </form>

        <div className="text-center text-sm text-muted pt-4 border-t border-line">
          <span>Already registered? </span>
          <Link to="/login" className="text-student font-medium hover:underline">
            Sign in here
          </Link>
        </div>
      </main>
    </div>
  );
};

export default Register;
