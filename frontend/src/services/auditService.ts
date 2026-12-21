import { api } from '../api/api';
import { AuditLogEntry, UserRole } from '../types';
import { storage } from './storage';

const STORAGE_KEY = 'grievai_audit_logs';

export interface AuditLogPage {
  items: AuditLogEntry[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuditIntegrityReport {
  valid: boolean;
  checked_count: number;
  valid_count: number;
  tip_seq: number | null;
  tip_hash: string | null;
  issues: Array<{
    id: string;
    chain_seq: number | null;
    action: string;
    reasons: string[];
  }>;
  verified_at: string;
  chain_version: string;
  threat_model: string;
}

export class AuditService {
  public static getAll(): AuditLogEntry[] {
    return storage.get<AuditLogEntry[]>(STORAGE_KEY, []);
  }

  public static async getAuditLogsAsync(params?: {
    page?: number;
    pageSize?: number;
    actorRole?: string;
    search?: string;
  }): Promise<AuditLogPage> {
    const res = await api.get('/admin/audit-logs', {
      params: {
        page: params?.page ?? 1,
        page_size: params?.pageSize ?? 50,
        actor_role: params?.actorRole && params.actorRole !== 'ALL' ? params.actorRole : undefined,
        search: params?.search?.trim() || undefined,
      },
    });
    const rawItems = Array.isArray(res.data?.items) ? res.data.items : [];
    const items: AuditLogEntry[] = rawItems.map((row: any) => ({
      id: String(row.id),
      timestamp: row.timestamp || new Date().toISOString(),
      actorId: String(row.actor_id || 'system'),
      actorName: row.actor_name || 'System',
      actorRole: (row.actor_role || 'system') as UserRole | 'system',
      action: row.action || 'UNKNOWN',
      grievanceId: row.entity_type === 'grievance' ? String(row.entity_id) : undefined,
      details: row.metadata ? JSON.stringify(row.metadata) : '',
      chainSeq: typeof row.chain_seq === 'number' ? row.chain_seq : undefined,
      entryHash: row.entry_hash ? String(row.entry_hash) : undefined,
    }));
    return {
      items,
      total: Number(res.data?.total ?? items.length),
      page: Number(res.data?.page ?? 1),
      pageSize: Number(res.data?.page_size ?? 50),
    };
  }

  public static async verifyIntegrityAsync(): Promise<AuditIntegrityReport> {
    const res = await api.get('/admin/audit-logs/verify');
    return res.data;
  }

  public static log(entry: {
    actorId: string;
    actorName: string;
    actorRole: UserRole | 'system';
    action: string;
    grievanceId?: string;
    details: string;
  }): AuditLogEntry {
    const all = this.getAll();
    const newEntry: AuditLogEntry = {
      ...entry,
      id: `audit_${Date.now()}`,
      timestamp: new Date().toISOString(),
    };
    storage.set(STORAGE_KEY, [newEntry, ...all].slice(0, 100));
    return newEntry;
  }
}
