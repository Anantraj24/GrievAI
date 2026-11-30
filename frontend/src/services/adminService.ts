import { User, Department, Category, SLAPolicy, InstitutionalIssue, UserRole, PriorityLevel } from '../types';
import { storage } from './storage';
import {
  INITIAL_USERS,
  INITIAL_DEPARTMENTS,
  INITIAL_CATEGORIES,
  INITIAL_SLA_POLICIES,
  INITIAL_INSTITUTIONAL_ISSUES,
} from './mockData';
import { AuditService } from './auditService';
import { api } from '../api/api';

function generateTemporaryPassword(): string {
  const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*';
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    throw new Error('Secure random password generator unavailable.');
  }
  return Array.from(bytes, (b) => charset[b % charset.length]).join('');
}

export class AdminService {
  // -------------------------------------------------------------------------
  // Live Backend Async Endpoints
  // -------------------------------------------------------------------------

  public static async getUsersAsync(): Promise<User[]> {
    try {
      const res = await api.get('/admin/users');
      if (Array.isArray(res.data)) {
        const liveUsers: User[] = res.data.map((u: any) => ({
          id: u.id,
          name: u.full_name,
          email: u.email,
          role: (u.role?.toLowerCase() as UserRole) || 'student',
          department: u.department || 'General',
          avatar: u.avatar_url || '',
          status: u.is_active ? 'active' : 'suspended',
          isActive: u.is_active,
          joinedDate: u.created_at ? u.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10),
        }));
        storage.set('grievai_users', liveUsers);
        return liveUsers;
      }
    } catch (err) {
      console.warn('Could not load users from backend admin router:', err);
    }
    return this.getUsers();
  }

  public static async updateUserStatusAsync(userId: string, isActive: boolean): Promise<User | null> {
    try {
      const res = await api.put(`/admin/users/${userId}`, { is_active: isActive });
      if (res.data) {
        const u = res.data;
        const mapped: User = {
          id: u.id,
          name: u.full_name,
          email: u.email,
          role: (u.role?.toLowerCase() as UserRole) || 'student',
          department: u.department || 'General',
          avatar: u.avatar_url || '',
          status: u.is_active ? 'active' : 'suspended',
          isActive: u.is_active,
          joinedDate: u.created_at ? u.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10),
        };
        this.saveUser(mapped);
        return mapped;
      }
    } catch (err) {
      console.warn('Backend user update unavailable, updating local cache:', err);
    }
    return this.updateUser(userId, { isActive, status: isActive ? 'active' : 'suspended' });
  }

  public static async getDepartmentsAsync(): Promise<Department[]> {
    try {
      const res = await api.get('/admin/departments');
      if (Array.isArray(res.data)) {
        const liveDepts: Department[] = res.data.map((d: any) => ({
          id: d.id,
          name: d.name,
          code: d.name.slice(0, 4).toUpperCase(),
          headName: 'Department Head',
          headEmail: 'head@institution.edu',
          headAuthorityName: 'Department Head',
          email: 'dept@institution.edu',
          activeCaseload: 0,
          targetResolutionHours: 24,
          slaComplianceRate: 98,
          status: d.is_active ? 'active' : 'inactive',
        }));
        storage.set('grievai_departments', liveDepts);
        return liveDepts;
      }
    } catch (err) {
      console.warn('Could not load departments from backend:', err);
    }
    return this.getDepartments();
  }

  public static async getCategoriesAsync(): Promise<Category[]> {
    try {
      const res = await api.get('/admin/categories');
      if (Array.isArray(res.data)) {
        const liveCats: Category[] = res.data.map((c: any) => ({
          id: c.id,
          name: c.name,
          departmentId: c.department_id || undefined,
          departmentName: c.department_name || undefined,
          defaultDepartment: c.department_name || 'Assigned Department',
          defaultPriority: (c.default_priority_policy || 'MEDIUM') as PriorityLevel,
          sensitivityLevel:
            c.default_priority_policy === 'CRITICAL' || c.default_priority_policy === 'HIGH'
              ? 'high'
              : 'medium',
          subcategories: (c.subcategories || []).map((s: any) => s.name),
        }));
        storage.set('grievai_categories', liveCats);
        return liveCats;
      }
    } catch (err) {
      console.warn('Could not load categories from backend:', err);
    }
    return this.getCategories();
  }

  public static async getSLARulesAsync(): Promise<SLAPolicy[]> {
    try {
      const res = await api.get('/admin/sla-rules');
      if (Array.isArray(res.data) && res.data.length > 0) {
        const current = this.getSLAPolicies();
        const mapped: SLAPolicy[] = res.data.map((r: any) => {
          const priorityLevel = (r.priority || 'MEDIUM') as PriorityLevel;
          const existing = current.find((p) => (p.priorityLevel || p.priority) === priorityLevel);
          return {
            id: r.id || `sla_${priorityLevel.toLowerCase()}`,
            priority: priorityLevel,
            priorityLevel,
            firstResponseHours: Math.max(1, Math.round((r.hours || 24) / 4)),
            resolutionHours: r.hours || 24,
            autoEscalateOnBreach: existing?.autoEscalateOnBreach ?? priorityLevel !== 'LOW',
          };
        });
        storage.set('grievai_sla_policies', mapped);
        return mapped;
      }
    } catch (err) {
      console.warn('Could not load SLA rules from backend:', err);
    }
    return this.getSLAPolicies();
  }

  public static async createUserAsync(userData: {
    name: string;
    email: string;
    role: UserRole;
    department?: string;
    password?: string;
  }): Promise<User | null> {
    try {
      const res = await api.post('/admin/users', {
        full_name: userData.name,
        email: userData.email,
        role: userData.role,
        password: userData.password || generateTemporaryPassword(),
      });
      if (res.data) {
        const u = res.data;
        const liveUser: User = {
          id: u.id,
          name: u.full_name,
          email: u.email,
          role: (u.role?.toLowerCase() as UserRole) || userData.role,
          department: u.department || userData.department || 'General',
          avatar: u.avatar_url || '',
          status: u.is_active ? 'active' : 'suspended',
          isActive: u.is_active,
          joinedDate: u.created_at ? u.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10),
        };
        const current = this.getUsers();
        storage.set('grievai_users', [liveUser, ...current.filter((x) => x.id !== liveUser.id)]);
        return liveUser;
      }
    } catch (err) {
      console.warn('Failed to create user on backend, saving locally:', err);
    }
    return this.createUser(userData);
  }

  public static async createDepartmentAsync(data: { name: string; description?: string }): Promise<Department | null> {
    try {
      const res = await api.post('/admin/departments', {
        name: data.name,
        description: data.description || null,
        is_active: true,
      });
      if (res.data) {
        const d = res.data;
        const liveDept: Department = {
          id: d.id,
          name: d.name,
          code: d.name.slice(0, 4).toUpperCase(),
          headName: 'Department Head',
          headAuthorityName: 'Department Head',
          email: 'dept@institution.edu',
          activeCaseload: 0,
          targetResolutionHours: 24,
          slaComplianceRate: 98,
          status: d.is_active ? 'active' : 'inactive',
        };
        const current = this.getDepartments();
        storage.set('grievai_departments', [liveDept, ...current.filter((x) => x.id !== liveDept.id)]);
        return liveDept;
      }
    } catch (err) {
      console.error('Failed to create department on backend:', err);
    }
    return null;
  }

  public static async createCategoryAsync(data: {
    name: string;
    default_priority_policy?: string;
  }): Promise<Category | null> {
    try {
      const res = await api.post('/admin/categories', {
        name: data.name,
        default_priority_policy: data.default_priority_policy || 'MEDIUM',
        is_active: true,
      });
      if (res.data) {
        const c = res.data;
        const liveCat: Category = {
          id: c.id,
          name: c.name,
          defaultPriority: c.default_priority_policy || 'MEDIUM',
          subcategories: (c.subcategories || []).map((s: any) => s.name),
        };
        const current = this.getCategories();
        storage.set('grievai_categories', [liveCat, ...current.filter((x) => x.id !== liveCat.id)]);
        return liveCat;
      }
    } catch (err) {
      console.error('Failed to create category on backend:', err);
    }
    return null;
  }

  public static async updateSLARuleAsync(priority: string, hours: number): Promise<boolean> {
    try {
      await api.put(`/admin/sla-rules/${priority.toUpperCase()}`, { hours });
      return true;
    } catch (err) {
      console.error('Failed to update SLA rule on backend:', err);
      return false;
    }
  }

  public static async getInstitutionalIssuesAsync(): Promise<InstitutionalIssue[]> {
    try {
      const res = await api.get('/admin/institutional-issues');
      if (Array.isArray(res.data)) {
        const liveIssues: InstitutionalIssue[] = res.data.map((item: any) => {
          const linked = (item.members || []).map((m: any) => m.grievance_code || m.grievance_id);
          const rawStatus = (item.status || '').toLowerCase();
          const mappedStatus: 'Investigating' | 'Mitigation In Progress' | 'Resolved' =
            rawStatus.includes('resolved')
              ? 'Resolved'
              : rawStatus.includes('progress')
                ? 'Mitigation In Progress'
                : 'Investigating';

          return {
            id: item.id,
            title: item.title,
            description: `Cluster issue affecting ${item.related_grievance_count || linked.length} complaints.`,
            department: item.category_name || 'Campus Infrastructure',
            category: item.category_name || 'General',
            location: (item.affected_locations && item.affected_locations[0]) || 'Campus Wide',
            affectedStudentsCount: item.related_grievance_count || linked.length,
            linkedGrievanceIds: linked,
            grievanceIds: linked,
            severity: 'CRITICAL',
            status: mappedStatus,
            detectedAt: item.first_reported_at || new Date().toISOString(),
            lastUpdated: item.last_reported_at || new Date().toISOString(),
            recommendedMitigation: 'Deploy facilities team for inspection and corrective repair.',
          };
        });
        storage.set('grievai_institutional_issues', liveIssues);
        return liveIssues;
      }
    } catch (err) {
      console.warn('Could not load institutional issues from backend:', err);
    }
    return this.getInstitutionalIssues();
  }

  // -------------------------------------------------------------------------
  // Synchronous Methods with local fallback
  // -------------------------------------------------------------------------

  public static getUsers(): User[] {
    return storage.get<User[]>('grievai_users', INITIAL_USERS).map((u) => ({
      ...u,
      isActive: u.isActive ?? u.status === 'active',
    }));
  }

  public static saveUser(user: User): User {
    const users = this.getUsers();
    const index = users.findIndex((u) => u.id === user.id);
    const updated =
      index >= 0 ? users.map((u, idx) => (idx === index ? user : u)) : [user, ...users];
    storage.set('grievai_users', updated);
    AuditService.log({
      actorId: 'admin',
      actorName: 'Admin',
      actorRole: 'admin',
      action: index >= 0 ? 'UPDATE_USER' : 'CREATE_USER',
      details: `User "${user.name}" (${user.email}) saved with role ${user.role}.`,
    });
    return user;
  }

  public static createUser(userData: Partial<User> & { name: string; email: string; role: UserRole }): User {
    const newUser: User = {
      department: 'Estate & Campus Facilities',
      avatar: '',
      designation: 'Staff',
      phone: '',
      joinedDate: new Date().toISOString().slice(0, 10),
      status: 'active',
      isActive: true,
      ...userData,
      id: `usr_${Date.now()}`,
      name: userData.name,
      email: userData.email,
      role: userData.role,
    };
    return this.saveUser(newUser);
  }

  public static updateUser(userId: string, updates: Partial<User>): User | null {
    const users = this.getUsers();
    const user = users.find((u) => u.id === userId);
    if (!user) return null;
    const merged = { ...user, ...updates };
    return this.saveUser(merged);
  }

  public static getDepartments(): Department[] {
    return storage.get<Department[]>('grievai_departments', INITIAL_DEPARTMENTS);
  }

  public static saveDepartment(dept: Department): Department {
    const depts = this.getDepartments();
    const index = depts.findIndex((d) => d.id === dept.id);
    const updated =
      index >= 0 ? depts.map((d, idx) => (idx === index ? dept : d)) : [dept, ...depts];
    storage.set('grievai_departments', updated);
    AuditService.log({
      actorId: 'admin',
      actorName: 'Admin',
      actorRole: 'admin',
      action: index >= 0 ? 'UPDATE_DEPARTMENT' : 'CREATE_DEPARTMENT',
      details: `Department "${dept.name}" (${dept.code}) updated.`,
    });
    return dept;
  }

  public static updateDepartment(deptId: string, updates: Partial<Department>): Department | null {
    const depts = this.getDepartments();
    const dept = depts.find((d) => d.id === deptId);
    if (!dept) return null;
    const merged = { ...dept, ...updates };
    return this.saveDepartment(merged);
  }

  public static getCategories(): Category[] {
    return storage.get<Category[]>('grievai_categories', INITIAL_CATEGORIES);
  }

  public static saveCategory(cat: Category): Category {
    const cats = this.getCategories();
    const index = cats.findIndex((c) => c.id === cat.id);
    const updated =
      index >= 0 ? cats.map((c, idx) => (idx === index ? cat : c)) : [cat, ...cats];
    storage.set('grievai_categories', updated);
    return cat;
  }

  public static getSLAPolicies(): SLAPolicy[] {
    return storage.get<SLAPolicy[]>('grievai_sla_policies', INITIAL_SLA_POLICIES);
  }

  public static saveSLAPolicies(policies: SLAPolicy[]): void {
    storage.set('grievai_sla_policies', policies);
    AuditService.log({
      actorId: 'admin',
      actorName: 'Admin',
      actorRole: 'admin',
      action: 'UPDATE_SLA_POLICIES',
      details: 'SLA threshold policies modified.',
    });
  }

  public static getInstitutionalIssues(): InstitutionalIssue[] {
    return storage.get<InstitutionalIssue[]>('grievai_institutional_issues', INITIAL_INSTITUTIONAL_ISSUES);
  }

  public static getInstitutionalIssueById(id: string): InstitutionalIssue | undefined {
    return this.getInstitutionalIssues().find((i) => i.id === id);
  }

  public static saveInstitutionalIssue(issue: InstitutionalIssue): InstitutionalIssue {
    const issues = this.getInstitutionalIssues();
    const index = issues.findIndex((i) => i.id === issue.id);
    const nextIssue = { ...issue, lastUpdated: new Date().toISOString() };
    const updated =
      index >= 0 ? issues.map((i, idx) => (idx === index ? nextIssue : i)) : [nextIssue, ...issues];
    storage.set('grievai_institutional_issues', updated);
    AuditService.log({
      actorId: 'admin',
      actorName: 'Admin',
      actorRole: 'admin',
      action: 'UPDATE_INSTITUTIONAL_ISSUE',
      details: `Cluster ${issue.id} ("${issue.title}") updated. Status: ${issue.status}.`,
    });
    return nextIssue;
  }
}
