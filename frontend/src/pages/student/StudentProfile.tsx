import React, { useState, useId } from 'react';
import { ShieldCheck, Bell } from 'lucide-react';
import Layout from '../../components/Layout';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass } from '../../components/ui/FormControls';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const StudentProfile: React.FC = () => {
  useDocumentTitle('Student Profile & Settings', 'Manage your institutional contact info and alerts.');
  const { user, updateCurrentUser } = useAuth();
  const toast = useToast();

  const nameId = useId();
  const studentIdInput = useId();
  const emailId = useId();
  const phoneId = useId();
  const deptId = useId();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [studentId, setStudentId] = useState(user?.studentId || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [department, setDepartment] = useState(user?.department || 'CSBS');

  const [emailAlerts, setEmailAlerts] = useState(true);
  const [slaAlerts, setSlaAlerts] = useState(true);
  const [triageSummaryAlerts, setTriageSummaryAlerts] = useState(true);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateCurrentUser({
      name: name.trim() || user?.name,
      email: email.trim() || user?.email,
      studentId: studentId.trim() || undefined,
      phone: phone.trim() || undefined,
      department: department.trim() || undefined,
    });
    toast.success('Profile preferences saved for this session.');
  };

  return (
    <Layout userRoleLabel="Student Portal">
      <div className="flex flex-col gap-6 max-w-4xl mx-auto w-full">
        <div>
          <h1>Student Profile & Settings</h1>
          <p className="text-sm text-muted mt-1">
            Review your institutional identity and configure alert preferences.
          </p>
        </div>

        <form onSubmit={handleSave} className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          <div className="md:col-span-7 bg-surface border border-line rounded-panel p-6 flex flex-col gap-4">
            <div className="flex items-center gap-4 pb-4 border-b border-line">
              <Avatar name={user?.name} src={user?.avatar} size="lg" tone="student" />
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-ink truncate">{user?.name}</h2>
                <p className="text-xs text-muted truncate">{user?.email}</p>
                {user?.studentId && (
                  <p className="text-xs font-mono text-student mt-0.5">{user.studentId}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField id={nameId} label="Full name">
                <input
                  id={nameId}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputBaseClass}
                />
              </FormField>

              <FormField id={studentIdInput} label="Student ID">
                <input
                  id={studentIdInput}
                  type="text"
                  value={studentId}
                  onChange={(e) => setStudentId(e.target.value)}
                  placeholder="e.g. 241001020020"
                  className={`${inputBaseClass} font-mono`}
                />
              </FormField>
            </div>

            <FormField id={emailId} label="Institutional email">
              <input
                id={emailId}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputBaseClass}
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField id={phoneId} label="Phone number">
                <input
                  id={phoneId}
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 ..."
                  className={inputBaseClass}
                />
              </FormField>

              <FormField id={deptId} label="Academic department">
                <input
                  id={deptId}
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className={inputBaseClass}
                />
              </FormField>
            </div>

            <div className="pt-2">
              <Button type="submit" className="w-full sm:w-auto">
                Save changes
              </Button>
            </div>
          </div>

          <div className="md:col-span-5 flex flex-col gap-4">
            <div className="bg-surface border border-line rounded-panel p-5 flex flex-col gap-3">
              <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Bell className="w-4 h-4 text-student" aria-hidden="true" />
                <span>Notification channels</span>
              </h2>

              <label className="flex items-start justify-between gap-3 p-3 rounded-control bg-canvas border border-line cursor-pointer text-sm">
                <div>
                  <span className="font-medium text-ink block">Email case updates</span>
                  <span className="text-xs text-muted">
                    Send status notices to your university email
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={emailAlerts}
                  onChange={(e) => setEmailAlerts(e.target.checked)}
                  className="mt-1 rounded border-line-strong text-student focus:ring-student"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3 rounded-control bg-canvas border border-line cursor-pointer text-sm">
                <div>
                  <span className="font-medium text-ink block">SLA deadline alerts</span>
                  <span className="text-xs text-muted">
                    Notify when a case nears or passes its SLA window
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={slaAlerts}
                  onChange={(e) => setSlaAlerts(e.target.checked)}
                  className="mt-1 rounded border-line-strong text-student focus:ring-student"
                />
              </label>

              <label className="flex items-start justify-between gap-3 p-3 rounded-control bg-canvas border border-line cursor-pointer text-sm">
                <div>
                  <span className="font-medium text-ink block">Triage classification preview</span>
                  <span className="text-xs text-muted">
                    Show department routing reasoning on case pages
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={triageSummaryAlerts}
                  onChange={(e) => setTriageSummaryAlerts(e.target.checked)}
                  className="mt-1 rounded border-line-strong text-student focus:ring-student"
                />
              </label>
            </div>

            <div className="bg-surface border border-line rounded-panel p-5 flex flex-col gap-2">
              <h2 className="text-sm font-semibold text-ink flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-authority" aria-hidden="true" />
                <span>Privacy & anti-retaliation</span>
              </h2>
              <p className="text-xs text-muted leading-relaxed">
                Grievances filed through this registry are governed by institutional non-retaliation
                standards. Anonymous submissions conceal your identity from non-administrative views.
              </p>
            </div>
          </div>
        </form>
      </div>
    </Layout>
  );
};

export default StudentProfile;
