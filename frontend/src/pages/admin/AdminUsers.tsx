import React, { useState, useEffect, useId } from 'react';
import { UserPlus, Search } from 'lucide-react';
import AdminLayout from '../../components/AdminLayout';
import { AdminService } from '../../services/adminService';
import { User, UserRole } from '../../types';
import { Modal } from '../../components/common/Modal';
import { Avatar } from '../../components/ui/Avatar';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass, selectBaseClass } from '../../components/ui/FormControls';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export const AdminUsers: React.FC = () => {
  useDocumentTitle('User Access Management', 'Manage student, authority officer, and administrator accounts.');
  const toast = useToast();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);

  const nameInputId = useId();
  const emailInputId = useId();
  const roleSelectId = useId();
  const deptSelectId = useId();

  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('authority');
  const [newDept, setNewDept] = useState('Estate & Campus Facilities');
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AdminService.getUsersAsync()
      .then((list) => {
        if (!cancelled) setUsers(list);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newEmail.trim()) return;

    setCreating(true);
    try {
      const created = await AdminService.createUserAsync({
        name: newName.trim(),
        email: newEmail.trim(),
        role: newRole,
        department: newDept,
      });
      if (created) {
        setUsers((prev) => [created, ...prev.filter((u) => u.id !== created.id)]);
        toast.success(`Registered ${created.name} (${created.role}).`);
      }
      setIsModalOpen(false);
      setNewName('');
      setNewEmail('');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleStatus = async (user: User) => {
    const nextActive = !user.isActive;
    const updated = await AdminService.updateUserStatusAsync(user.id, nextActive);
    if (updated) {
      setUsers((prev) => prev.map((u) => (u.id === user.id ? updated : u)));
      toast.info(`${updated.name} is now ${updated.isActive ? 'active' : 'deactivated'}.`);
    }
  };

  const filtered = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    const matchesSearch =
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.studentId && u.studentId.toLowerCase().includes(q));
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter;
    return matchesSearch && matchesRole;
  });

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 w-full">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1>User Access Management</h1>
            <p className="text-sm text-muted mt-1">
              Manage student, department officer, and ombudsman accounts.
            </p>
          </div>

          <Button tone="admin" size="sm" onClick={() => setIsModalOpen(true)}>
            <UserPlus className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
            Register user
          </Button>
        </div>

        <div className="bg-surface border border-line rounded-panel p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <label htmlFor="admin-users-search" className="sr-only">
              Search users
            </label>
            <Search
              className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="admin-users-search"
              type="text"
              placeholder="Search by name, email, or student ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`${inputBaseClass} pl-9`}
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {['ALL', 'student', 'authority', 'admin'].map((role) => (
              <button
                key={role}
                type="button"
                onClick={() => setRoleFilter(role)}
                className={`px-3 py-1.5 rounded-control text-xs font-medium capitalize transition-colors border ${roleFilter === role
                  ? 'bg-admin text-surface border-admin'
                  : 'bg-canvas text-muted hover:text-ink border-line'
                  }`}
              >
                {role === 'ALL' ? 'All roles' : role}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <LoadingSkeleton rows={5} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No users match your filter"
            description="Adjust the role filter or search keyword."
            actionText="Clear filters"
            onAction={() => {
              setSearchQuery('');
              setRoleFilter('ALL');
            }}
          />
        ) : (
          <div className="bg-surface border border-line rounded-panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[700px]">
                <thead>
                  <tr className="border-b border-line bg-subtle/50 text-xs font-medium text-muted">
                    <th className="py-3 px-5">User</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Department / ID</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line text-sm">
                  {filtered.map((u) => (
                    <tr key={u.id} className="hover:bg-subtle/35 transition-colors">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <Avatar
                            name={u.name}
                            src={u.avatar}
                            size="sm"
                            tone={u.role === 'admin' ? 'admin' : u.role === 'authority' ? 'authority' : 'student'}
                          />
                          <div>
                            <p className="font-medium text-ink">{u.name}</p>
                            <p className="text-xs text-muted font-mono">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-tag text-xs font-medium capitalize border ${u.role === 'admin'
                            ? 'bg-admin-tint text-admin border-[#FDE68A]'
                            : u.role === 'authority'
                              ? 'bg-authority-tint text-authority border-[#B5DFDC]'
                              : 'bg-student-tint text-student border-[#BFD3F8]'
                            }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-ink">
                        <p>{u.department || 'General'}</p>
                        {u.studentId && (
                          <p className="font-mono text-muted">{u.studentId}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-tag text-xs font-medium border ${u.isActive
                            ? 'bg-status-success-bg text-status-success border-status-success-border'
                            : 'bg-status-danger-bg text-status-danger border-status-danger-border'
                            }`}
                        >
                          {u.isActive ? 'Active' : 'Deactivated'}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(u)}
                          className="text-xs font-medium text-ink hover:bg-subtle px-3 py-1.5 rounded-control bg-canvas border border-line transition-colors"
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <Modal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          title="Register new institutional user"
        >
          <form onSubmit={handleCreateUser} className="flex flex-col gap-4">
            <FormField id={nameInputId} label="Full name" required>
              <input
                id={nameInputId}
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Dr. S. K. Roy"
                className={inputBaseClass}
              />
            </FormField>

            <FormField id={emailInputId} label="Institutional email" required>
              <input
                id={emailInputId}
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="skroy@institution.edu"
                className={inputBaseClass}
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <FormField id={roleSelectId} label="Role">
                <select
                  id={roleSelectId}
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className={selectBaseClass}
                >
                  <option value="student">Student</option>
                  <option value="authority">Department authority</option>
                  <option value="admin">System admin</option>
                </select>
              </FormField>

              <FormField id={deptSelectId} label="Department">
                <select
                  id={deptSelectId}
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                  className={selectBaseClass}
                >
                  <option value="Estate & Campus Facilities">Estate & Campus Facilities</option>
                  <option value="Academic Affairs">Academic Affairs</option>
                  <option value="IT & Digital Services">IT & Digital Services</option>
                  <option value="Hostel & Residence">Hostel & Residence</option>
                  <option value="Campus Safety & Harassment">Campus Safety & Harassment</option>
                  <option value="Finance & Accounts">Finance & Accounts</option>
                </select>
              </FormField>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-line">
              <Button variant="secondary" size="sm" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" tone="admin" size="sm" loading={creating}>
                Register user
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AdminLayout>
  );
};

export default AdminUsers;
