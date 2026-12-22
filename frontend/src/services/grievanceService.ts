import { AIAnalysisResult, Grievance, GrievanceStatus, PriorityLevel, FeedbackRating, UserRole } from '../types';
import { storage } from './storage';
import { INITIAL_GRIEVANCES, INITIAL_SLA_POLICIES } from './mockData';
import { AIEngine } from './aiEngine';
import { api } from '../api/api';

const STORAGE_KEY = 'grievai_grievances';

const BACKEND_ALLOWED_TRANSITIONS: Record<string, string[]> = {
  SUBMITTED: ['PENDING_REVIEW', 'ASSIGNED', 'CLOSED', 'REJECTED'],
  PENDING_REVIEW: ['ASSIGNED', 'NEEDS_INFORMATION', 'REJECTED'],
  NEEDS_INFORMATION: ['PENDING_REVIEW', 'ASSIGNED', 'REJECTED'],
  ASSIGNED: ['IN_PROGRESS', 'ESCALATED', 'NEEDS_INFORMATION', 'CLOSED', 'REJECTED'],
  IN_PROGRESS: ['RESOLVED', 'ESCALATED', 'NEEDS_INFORMATION', 'CLOSED', 'REJECTED'],
  RESOLVED: ['CLOSED', 'REOPENED'],
  REOPENED: ['PENDING_REVIEW', 'ASSIGNED', 'IN_PROGRESS'],
  ESCALATED: ['IN_PROGRESS', 'RESOLVED', 'NEEDS_INFORMATION'],
  CLOSED: [],
  REJECTED: [],
};

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeToBackendStatus(raw: string): string {
  const upper = raw.toUpperCase().replace(/\s+/g, '_').trim();
  if (upper === 'UNDER_REVIEW') return 'PENDING_REVIEW';
  if (upper === 'INFORMATION_REQUESTED') return 'NEEDS_INFORMATION';
  if (upper === 'DUPLICATE_CLOSED') return 'CLOSED';
  return upper;
}

export function planStatusTransitions(fromStatus: string, toStatus: string): string[] | null {
  const start = normalizeToBackendStatus(fromStatus);
  const goal = normalizeToBackendStatus(toStatus);
  if (start === goal) return [];
  const queue: Array<{ state: string; path: string[] }> = [{ state: start, path: [] }];
  const visited = new Set<string>([start]);
  while (queue.length > 0) {
    const current = queue.shift()!;
    const nextStates = BACKEND_ALLOWED_TRANSITIONS[current.state] ?? [];
    for (const next of nextStates) {
      const nextPath = [...current.path, next];
      if (next === goal) return nextPath;
      if (!visited.has(next)) {
        visited.add(next);
        queue.push({ state: next, path: nextPath });
      }
    }
  }
  return null;
}

export function isBackendGrievanceId(id: string): boolean {
  return UUID_REGEX.test(id);
}

export function mapBackendGrievance(bg: any): Grievance {
  const rawStatus = (bg.status || 'SUBMITTED').toUpperCase();
  const statusStr = rawStatus.toLowerCase();
  const normalizedStatus: GrievanceStatus =
    statusStr === 'in_progress' || statusStr === 'assigned'
      ? 'in_progress'
      : statusStr === 'under_review' || statusStr === 'pending_review' || statusStr === 'reopened'
        ? 'under_review'
        : statusStr === 'information_requested' || statusStr === 'needs_information'
          ? 'information_requested'
          : statusStr === 'resolved'
            ? 'resolved'
            : statusStr === 'escalated'
              ? 'escalated'
              : statusStr === 'duplicate_closed'
                ? 'duplicate_closed'
                : statusStr === 'closed' || statusStr === 'rejected'
                  ? 'closed'
                  : 'submitted';

  const historyArr = Array.isArray(bg.status_history) ? bg.status_history : [];
  const latestResolved = [...historyArr]
    .reverse()
    .find((sh: any) => String(sh?.new_status || sh?.to_status || '').toUpperCase() === 'RESOLVED');
  const latestNeedsInfo = [...historyArr]
    .reverse()
    .find(
      (sh: any) =>
        String(sh?.new_status || sh?.to_status || '').toUpperCase() === 'NEEDS_INFORMATION'
    );
  const latestEscalated = [...historyArr]
    .reverse()
    .find((sh: any) => String(sh?.new_status || sh?.to_status || '').toUpperCase() === 'ESCALATED');

  return {
    id: bg.id,
    trackingCode: bg.grievance_code || `TRK-${bg.id?.slice(0, 8)}`,
    title: bg.title || 'Untitled Grievance',
    description: bg.description || '',
    category: bg.category_name || bg.category?.name || bg.ai_analysis?.category || 'General',
    subcategory: bg.subcategory_name || bg.subcategory?.name || 'General Support',
    location: bg.location || 'Main Campus',
    studentId: bg.student_id || 'student',
    studentName: bg.is_anonymous ? 'Anonymous Student' : bg.student_name || 'Student',
    studentEmail: bg.is_anonymous ? 'anonymous@institution.edu' : bg.student_email || 'student@institution.edu',
    assignedAuthorityId: bg.assigned_authority_id || undefined,
    assignedAuthorityName: bg.assigned_authority_name || undefined,
    department: bg.assigned_department_name || bg.assigned_department?.name || 'General Administration',
    priority: (bg.priority || 'MEDIUM') as PriorityLevel,
    status: normalizedStatus,
    rawStatus,
    resolutionSummary: latestResolved?.reason || undefined,
    infoRequestedText:
      normalizedStatus === 'information_requested' ? latestNeedsInfo?.reason || undefined : undefined,
    escalationReason: latestEscalated?.reason || undefined,
    createdAt: bg.created_at || new Date().toISOString(),
    updatedAt: bg.updated_at || new Date().toISOString(),
    slaDeadline: bg.sla_deadline || new Date(Date.now() + 48 * 3600 * 1000).toISOString(),
    slaBreached: bg.sla_breached || false,
    aiAnalysis: bg.ai_analysis
      ? {
          summary: bg.ai_analysis.issue_summary || bg.description?.slice(0, 120) || '',
          category: bg.ai_analysis.category || bg.category_name || 'General',
          subcategory: bg.ai_analysis.subcategory || '',
          confidenceScore:
            typeof bg.ai_analysis.confidence === 'number' && bg.ai_analysis.confidence > 0
              ? Math.round(bg.ai_analysis.confidence * 100)
              : 0,
          priority: (bg.priority || 'MEDIUM') as PriorityLevel,
          priorityReason: (bg.priority_reasons && bg.priority_reasons[0]) || 'Standard priority rule matched.',
          urgencyScore: bg.priority === 'CRITICAL' ? 10 : bg.priority === 'HIGH' ? 8 : 5,
          sentiment: bg.ai_analysis.safety_signal ? 'Very Negative' : 'Neutral',
          recommendedDepartment: bg.assigned_department_name || 'Administration',
          routingReason: 'Department routing rule matched.',
          extractedEntities: bg.location ? [{ label: 'Location', value: bg.location, category: 'location' }] : [],
          similarGrievances: [],
          severitySignals: bg.ai_analysis.safety_signal ? ['Safety signal detected'] : [],
          suggestedAction: 'Review case details and assign to duty supervisor.',
          analyzedAt: bg.created_at || new Date().toISOString(),
          provider: bg.ai_analysis.provider || undefined,
          modelName: bg.ai_analysis.model_name || undefined,
          fallback: Boolean(bg.ai_analysis.fallback),
          fallbackReason: bg.ai_analysis.fallback_reason || null,
          aiStatus: bg.ai_analysis.status || undefined,
          stage: bg.ai_analysis.stage || undefined,
          priorityReasons: bg.ai_analysis.priority_reasons || bg.priority_reasons || [],
          scoringBreakdown: bg.ai_analysis.scoring_breakdown || null,
        }
      : AIEngine.analyze(bg.description || '', bg.location),
    timeline: (bg.status_history || []).map((sh: any, idx: number) => ({
      id: sh.id || `sh_${idx}`,
      title: `Status: ${sh.new_status || sh.to_status || 'Updated'}`,
      description: sh.reason || `Status updated to ${sh.new_status || sh.to_status}`,
      timestamp: sh.created_at || new Date().toISOString(),
      actor: sh.actor_name || sh.changed_by_user_id || 'System',
      actorRole: 'authority',
      type: 'status_change',
    })),
    comments: (bg.comments || []).map((c: any) => ({
      id: c.id,
      authorId: c.author_id,
      authorName: c.author_name || 'Staff',
      authorRole: (c.author_role || 'student') as UserRole,
      authorAvatar: '',
      content: c.content,
      timestamp: c.created_at,
      isInternalOnly: c.is_internal_only ?? c.is_internal ?? false,
    })),
    attachments: (bg.evidence || []).map((ev: any) => ({
      id: ev.id,
      name: ev.original_filename || ev.file_name || 'Evidence Attachment',
      size: `${Math.max(1, Math.round((ev.file_size_bytes || 1024) / 1024))} KB`,
      type: ev.mime_type || 'application/octet-stream',
      url: ev.file_url || `${api.defaults.baseURL}/grievances/${bg.id}/evidence/${ev.id}`,
      uploadedAt: ev.created_at || ev.uploaded_at || new Date().toISOString(),
    })),
    feedback: bg.feedback
      ? {
          rating: bg.feedback.rating,
          tags: bg.feedback.tags || ['Resolution recorded'],
          feedbackText: bg.feedback.feedback_text || bg.feedback.comment || '',
          submittedAt: bg.feedback.submitted_at || bg.feedback.created_at || new Date().toISOString(),
        }
      : undefined,
  };
}

export class GrievanceService {
  private static lastApiError: string | null = null;

  public static getLastError(): string | null {
    return this.lastApiError;
  }

  /**
   * Fetch all grievances from the FastAPI backend and synchronize the local cache.
   * Returns live data (including an empty array when valid) or falls back to cached data if unreachable.
   */
  public static async getAllAsync(filters?: {
    status?: string;
    department_id?: string;
    category_id?: string;
  }): Promise<{ items: Grievance[]; isLive: boolean }> {
    try {
      const res = await api.get('/grievances', { params: { page_size: 100, ...filters } });
      const rawItems = Array.isArray(res.data?.items)
        ? res.data.items
        : Array.isArray(res.data)
          ? res.data
          : null;
      if (rawItems) {
        const liveGrievances = rawItems.map(mapBackendGrievance);
        storage.set(STORAGE_KEY, liveGrievances);
        return { items: liveGrievances, isLive: true };
      }
    } catch (err) {
      console.warn('Backend unavailable, reading cached grievances:', err);
    }
    return { items: this.getAll(), isLive: false };
  }

  /**
   * Fetch a single grievance by ID from the backend, updating cache if found.
   */
  public static async getByIdAsync(id: string): Promise<Grievance | undefined> {
    try {
      const res = await api.get(`/grievances/${id}`);
      if (res.data) {
        const item = mapBackendGrievance(res.data);
        const cached = this.getAll();
        const exists = cached.some((g) => g.id === item.id);
        storage.set(
          STORAGE_KEY,
          exists ? cached.map((g) => (g.id === item.id ? item : g)) : [item, ...cached]
        );
        return item;
      }
    } catch (err) {
      console.warn(`Could not fetch grievance ${id} from API:`, err);
    }
    return this.getById(id);
  }

  public static async getSLAPolicyAsync(): Promise<{
    policy_version: string;
    tiers: Array<{
      priority: PriorityLevel;
      resolution_hours: number;
      proposed_response_hours: number;
      auto_escalate_on_breach: boolean;
      description?: string;
    }>;
  }> {
    try {
      const res = await api.get('/grievances/sla-policy');
      if (res.data && Array.isArray(res.data.tiers)) {
        return res.data;
      }
    } catch {
      // Fallback mirrors authoritative backend defaults when offline
    }
    return {
      policy_version: 'sla-v2.0',
      tiers: INITIAL_SLA_POLICIES.map((p) => ({
        priority: (p.priorityLevel || p.priority || 'MEDIUM') as PriorityLevel,
        resolution_hours: p.resolutionHours,
        proposed_response_hours: p.firstResponseHours,
        auto_escalate_on_breach: p.autoEscalateOnBreach ?? true,
      })),
    };
  }

  public static async previewTriageAsync(
    payload: {
      title?: string;
      description: string;
      location?: string;
      category_id?: string;
      use_ai?: boolean;
    },
    signal?: AbortSignal
  ): Promise<AIAnalysisResult> {
    try {
      const res = await api.post('/grievances/triage-preview', payload, { signal });
      const d = res.data;
      return {
        summary: d.issue_summary || payload.description.slice(0, 140),
        category: d.category || 'Pending AI Classification',
        subcategory: d.subcategory || '',
        confidenceScore: typeof d.confidence === 'number' ? Math.round(d.confidence * 100) : 0,
        priority: (d.priority || 'MEDIUM') as PriorityLevel,
        priorityReason: (d.priority_reasons && d.priority_reasons[0]) || 'Preliminary MCDM rule applied.',
        urgencyScore: d.priority === 'CRITICAL' ? 10 : d.priority === 'HIGH' ? 8 : d.priority === 'LOW' ? 2 : 5,
        sentiment: d.safety_signal ? 'Very Negative' : 'Neutral',
        recommendedDepartment: d.recommended_department || 'Department Triage',
        routingReason: d.routing_reason || '',
        extractedEntities: payload.location ? [{ label: 'Location', value: payload.location, category: 'location' }] : [],
        similarGrievances: [],
        severitySignals: d.safety_signal ? ['Safety hazard detected'] : [],
        suggestedAction: d.is_real_ai ? 'Live AI preview generated.' : 'Preliminary rule-based suggestion.',
        analyzedAt: new Date().toISOString(),
        provider: d.provider,
        modelName: d.model_name || undefined,
        previewMode: d.mode,
        fallback: Boolean(d.fallback),
        fallbackReason: d.fallback_reason || null,
        priorityReasons: d.priority_reasons || [],
        scoringBreakdown: d.scoring_breakdown || null,
      };
    } catch (err: any) {
      if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
        throw err;
      }
      const localRule = AIEngine.analyze(payload.description, payload.location);
      return {
        ...localRule,
        confidenceScore: 0,
        provider: 'local_offline_rules',
        previewMode: 'local_offline_rule',
        routingReason: 'Offline keyword preview only (server unavailable; not Ollama AI inference).',
      };
    }
  }

  /**
   * Create grievance via live FastAPI backend.
   */
  public static async createAsync(data: {
    title?: string;
    description: string;
    location?: string;
    category_id?: string;
    subcategory_id?: string;
    is_anonymous?: boolean;
  }): Promise<Grievance | null> {
    try {
      const res = await api.post('/grievances', {
        title: data.title || data.description.slice(0, 60),
        description: data.description,
        location: data.location || 'Campus',
        category_id: data.category_id,
        subcategory_id: data.subcategory_id,
        is_anonymous: data.is_anonymous || false,
      });

      if (res.data) {
        const created = mapBackendGrievance(res.data);
        const currentList = this.getAll();
        storage.set(STORAGE_KEY, [created, ...currentList.filter((g) => g.id !== created.id)]);
        return created;
      }
    } catch (err) {
      console.error('Failed to create grievance on backend:', err);
    }
    return null;
  }

  /**
   * Upload and attach evidence to a grievance via live FastAPI backend.
   */
  public static async uploadEvidenceAsync(grievanceId: string, file: File): Promise<any> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post(`/grievances/${grievanceId}/evidence`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  }

  /**
   * Update status via live FastAPI backend, automatically stepping through intermediate
   * state-machine transitions (e.g. PENDING_REVIEW -> ASSIGNED -> IN_PROGRESS -> RESOLVED).
   */
  public static async updateStatusAsync(
    id: string,
    status: string,
    reason?: string,
    _actorName?: string,
    _actorRole?: string,
    _knownCurrentStatus?: string
  ): Promise<boolean> {
    this.lastApiError = null;
    if (!isBackendGrievanceId(id)) {
      return false;
    }
    const targetStatus = normalizeToBackendStatus(status);

    try {
      const currentRes = await api.get(`/grievances/${id}`);
      const rawCurrent = currentRes?.data?.status || _knownCurrentStatus || 'SUBMITTED';
      const currentStatus = normalizeToBackendStatus(String(rawCurrent));

      if (currentStatus === targetStatus) {
        await this.getByIdAsync(id);
        return true;
      }

      const steps = planStatusTransitions(currentStatus, targetStatus);
      if (!steps) {
        this.lastApiError = `Cannot transition grievance from ${currentStatus} to ${targetStatus}.`;
        return false;
      }

      let prevState = currentStatus;
      for (let i = 0; i < steps.length; i += 1) {
        const nextStep = steps[i];
        const isFinalStep = i === steps.length - 1;
        await api.post(`/grievances/${id}/status`, {
          status: nextStep,
          reason: isFinalStep
            ? reason || `Updated to ${nextStep}`
            : `Workflow step: ${prevState} -> ${nextStep}`,
        });
        prevState = nextStep;
      }

      await this.getByIdAsync(id);
      return true;
    } catch (err: any) {
      this.lastApiError =
        err?.response?.data?.detail || err?.message || 'Failed to update grievance status.';
      console.error('Failed to update status on backend:', err);
      return false;
    }
  }

  /**
   * Formally resolve case via live FastAPI backend and dispatch official response to the student.
   */
  public static async resolveAsync(
    id: string,
    _actorName: string,
    resolutionSummary: string,
    _category?: string,
    officialDraftResponse?: string,
    knownCurrentStatus?: string
  ): Promise<boolean> {
    this.lastApiError = null;
    if (!isBackendGrievanceId(id)) {
      return false;
    }
    try {
      const trimmedDraft = officialDraftResponse?.trim() || '';
      const reason = trimmedDraft
        ? `${resolutionSummary}\n\nOfficial Notice: ${trimmedDraft}`
        : resolutionSummary;

      const success = await this.updateStatusAsync(
        id,
        'RESOLVED',
        reason,
        undefined,
        undefined,
        knownCurrentStatus
      );
      if (!success) {
        return false;
      }

      if (trimmedDraft) {
        const commentRes = await this.addCommentAsync(id, trimmedDraft, false);
        if (!commentRes) {
          this.lastApiError =
            this.lastApiError || 'Case resolved, but failed to post the official reply message.';
          return false;
        }
      }

      await this.getByIdAsync(id);
      return true;
    } catch (err: any) {
      this.lastApiError =
        err?.response?.data?.detail || err?.message || 'Failed to resolve grievance on backend.';
      console.error('Failed to resolve grievance on backend:', err);
      return false;
    }
  }

  /**
   * Generate AI response draft via live FastAPI backend with local fallback.
   */
  public static async draftResponseAsync(
    grievance: Grievance,
    tone: 'Formal' | 'Empathetic' | 'Direct'
  ): Promise<string> {
    try {
      const res = await api.post(`/grievances/${grievance.id}/response-draft`, { tone });
      if (res.data?.draft) {
        return res.data.draft;
      }
    } catch {
      // Fallback to local template generator when offline or for mock IDs
    }
    return AIEngine.generateOfficialDraft(grievance, tone);
  }

  /**
   * Add comment via live FastAPI backend.
   */
  public static async addCommentAsync(
    id: string,
    content: string,
    isInternal: boolean = false
  ): Promise<any> {
    this.lastApiError = null;
    try {
      const res = await api.post(`/grievances/${id}/comments`, {
        content,
        is_internal_only: isInternal,
      });
      return res.data;
    } catch (err: any) {
      this.lastApiError =
        err?.response?.data?.detail || err?.message || 'Failed to post message to case.';
      console.error('Failed to post comment to backend:', err);
      return null;
    }
  }

  /**
   * Submit feedback via live FastAPI backend.
   */
  public static async submitFeedbackAsync(
    id: string,
    rating: number,
    feedbackText?: string,
    tags?: string[],
    dimensions?: {
      easeOfUse?: number;
      accessibilityRating?: number;
      responseTimeRating?: number;
    }
  ): Promise<boolean> {
    try {
      await api.post(`/grievances/${id}/feedback`, {
        rating,
        ease_of_use: dimensions?.easeOfUse,
        accessibility_rating: dimensions?.accessibilityRating,
        response_time_rating: dimensions?.responseTimeRating,
        feedback_text: feedbackText || '',
        tags,
      });
      return true;
    } catch (err) {
      console.error('Failed to post feedback to backend:', err);
      return false;
    }
  }

  /**
   * Fetch AI analysis results from live FastAPI backend.
   */
  public static async getAIAnalysisAsync(id: string): Promise<any> {
    try {
      const res = await api.get(`/grievances/${id}/ai-analysis`);
      return res.data;
    } catch {
      return null;
    }
  }

  /**
   * Fetch related semantic duplicate grievances from live backend.
   */
  public static async getRelatedAsync(id: string): Promise<any[]> {
    try {
      const res = await api.get(`/grievances/${id}/related`);
      return Array.isArray(res.data) ? res.data : [];
    } catch {
      return [];
    }
  }

  public static async evaluateDuplicateAsync(id: string, targetId: string): Promise<any> {
    const res = await api.get(`/grievances/${id}/duplicate-evaluate`, {
      params: { target_id: targetId },
    });
    return res.data;
  }

  public static async submitDuplicateReviewAsync(
    id: string,
    payload: {
      target_id: string;
      decision: 'CONFIRMED' | 'REJECTED';
      primary_id?: string;
      reason: string;
      relation_type?: 'DUPLICATE' | 'RELATED' | 'UNRELATED';
    }
  ): Promise<any> {
    const res = await api.post(`/grievances/${id}/duplicate-review`, payload);
    return res.data;
  }

  // -------------------------------------------------------------------------
  // Synchronous / Local Cache Methods
  // -------------------------------------------------------------------------

  public static getAll(): Grievance[] {
    return storage.get<Grievance[]>(STORAGE_KEY, INITIAL_GRIEVANCES);
  }

  public static getById(id: string): Grievance | undefined {
    const all = this.getAll();
    const query = id.toLowerCase();
    return all.find(
      (g) => g.id.toLowerCase() === query || (g.trackingCode && g.trackingCode.toLowerCase() === query)
    );
  }

  public static getByStudent(studentId?: string, studentEmail?: string): Grievance[] {
    const all = this.getAll();
    if (!studentId && !studentEmail) return all;
    return all.filter(
      (g) =>
        (studentId && g.studentId === studentId) ||
        (studentEmail && g.studentEmail.toLowerCase() === studentEmail.toLowerCase())
    );
  }

  public static getByDepartment(department?: string): Grievance[] {
    const all = this.getAll();
    if (!department) return all;
    return all.filter((g) => g.department === department);
  }

  public static create(data: {
    title?: string;
    description: string;
    location?: string;
    category?: string;
    studentId: string;
    studentName: string;
    studentEmail: string;
    attachments?: Array<{ name: string; size: string; type: string; url: string }>;
  }): Grievance {
    const all = this.getAll();
    const count = all.length + 101;
    const caseId = `GRV-2026-${count}`;
    const trackingCode = `TRK-${Math.floor(1000 + Math.random() * 9000)}-${caseId.slice(-2)}`;

    const aiAnalysis = AIEngine.analyze(data.description, data.location);
    const hours = aiAnalysis.priority === 'CRITICAL' ? 12 : aiAnalysis.priority === 'HIGH' ? 24 : 48;
    const slaDeadline = new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();

    const title = data.title || aiAnalysis.summary.slice(0, 70);
    const category = data.category || aiAnalysis.category;
    const subcategory = aiAnalysis.subcategory;
    const department = aiAnalysis.recommendedDepartment;

    const newGrievance: Grievance = {
      id: caseId,
      trackingCode,
      title,
      description: data.description,
      category,
      subcategory,
      location: data.location || 'Main Campus',
      studentId: data.studentId,
      studentName: data.studentName,
      studentEmail: data.studentEmail,
      assignedAuthorityId: 'usr_authority_01',
      assignedAuthorityName: 'Department Review Officer',
      department,
      priority: aiAnalysis.priority,
      status: 'submitted',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      slaDeadline,
      slaBreached: false,
      aiAnalysis,
      attachments: (data.attachments || []).map((att, index) => ({
        ...att,
        id: `att_${Date.now()}_${index}`,
        uploadedAt: new Date().toISOString(),
      })),
      comments: [],
      timeline: [
        {
          id: `tl_${Date.now()}_1`,
          title: 'Grievance Submitted',
          description: `Case registered by ${data.studentName}.`,
          timestamp: new Date().toISOString(),
          actor: data.studentName,
          actorRole: 'student',
          type: 'submission',
        },
        {
          id: `tl_${Date.now()}_2`,
          title: 'Initial Triage Completed',
          description: `Classified as ${aiAnalysis.priority} (${aiAnalysis.confidenceScore}% match) and routed to ${department}.`,
          timestamp: new Date(Date.now() + 1000).toISOString(),
          actor: 'GrievAI Triage',
          actorRole: 'system',
          type: 'ai_analysis',
        },
      ],
      officialDraftResponse: AIEngine.generateOfficialDraft({
        id: caseId,
        title,
        description: data.description,
        location: data.location || 'Campus',
        category,
        department,
        studentName: data.studentName,
        assignedAuthorityName: 'Department Review Officer',
      } as Grievance),
    };

    storage.set(STORAGE_KEY, [newGrievance, ...all]);
    return newGrievance;
  }

  public static updateStatus(
    id: string,
    status: GrievanceStatus,
    actorName: string,
    actorRole: UserRole,
    note?: string
  ): Grievance | null {
    const all = this.getAll();
    const grievance = all.find((g) => g.id.toLowerCase() === id.toLowerCase());
    if (!grievance) return null;

    const oldStatus = grievance.status;
    grievance.status = status;
    grievance.updatedAt = new Date().toISOString();

    const timelineTitle =
      status === 'in_progress'
        ? 'Status: In Progress'
        : status === 'under_review'
          ? 'Status: Under Review'
          : status === 'information_requested'
            ? 'Information Requested'
            : status === 'resolved'
              ? 'Grievance Resolved'
              : status === 'escalated'
                ? 'Case Escalated'
                : status === 'duplicate_closed'
                  ? 'Closed as Duplicate'
                  : `Status changed to ${status}`;

    grievance.timeline.push({
      id: `tl_${Date.now()}`,
      title: timelineTitle,
      description:
        note || `Status updated from ${oldStatus.toUpperCase()} to ${status.toUpperCase()} by ${actorName}.`,
      timestamp: new Date().toISOString(),
      actor: actorName,
      actorRole,
      type: status === 'resolved' ? 'resolution' : status === 'escalated' ? 'escalation' : 'status_change',
    });

    storage.set(STORAGE_KEY, all);
    return grievance;
  }

  public static addComment(
    id: string,
    authorId: string,
    authorName: string,
    authorRole: UserRole,
    authorAvatar: string,
    content: string,
    isInternalOnly: boolean = false
  ): Grievance | null {
    const all = this.getAll();
    const grievance = all.find((g) => g.id.toLowerCase() === id.toLowerCase());
    if (!grievance) return null;

    const newComment = {
      id: `cmt_${Date.now()}`,
      authorId,
      authorName,
      authorRole,
      authorAvatar,
      content,
      timestamp: new Date().toISOString(),
      isInternalOnly,
    };

    grievance.comments.push(newComment);
    grievance.updatedAt = new Date().toISOString();

    grievance.timeline.push({
      id: `tl_${Date.now()}`,
      title: isInternalOnly ? 'Internal Note Added' : 'Message Posted',
      description: `${authorName} (${authorRole}): "${content.slice(0, 60)}"`,
      timestamp: new Date().toISOString(),
      actor: authorName,
      actorRole: authorRole,
      type: 'comment',
    });

    storage.set(STORAGE_KEY, all);
    return grievance;
  }

  public static resolve(
    id: string,
    actorName: string,
    resolutionSummary: string,
    rootCauseCategory: string,
    officialResponse?: string
  ): Grievance | null {
    const all = this.getAll();
    const grievance = all.find((g) => g.id.toLowerCase() === id.toLowerCase());
    if (!grievance) return null;

    grievance.status = 'resolved';
    grievance.resolutionSummary = resolutionSummary;
    grievance.rootCauseCategory = rootCauseCategory;
    if (officialResponse) {
      grievance.officialDraftResponse = officialResponse;
      grievance.comments.push({
        id: `cmt_res_${Date.now()}`,
        authorId: 'authority',
        authorName: actorName,
        authorRole: 'authority',
        authorAvatar: '',
        content: officialResponse,
        timestamp: new Date().toISOString(),
      });
    }

    grievance.timeline.push({
      id: `tl_${Date.now()}`,
      title: 'Grievance Resolved',
      description: `Resolution summary: ${resolutionSummary}. Root cause: ${rootCauseCategory}.`,
      timestamp: new Date().toISOString(),
      actor: actorName,
      actorRole: 'authority',
      type: 'resolution',
    });

    storage.set(STORAGE_KEY, all);
    return grievance;
  }

  public static escalate(
    id: string,
    actorName: string,
    tier: 1 | 2 | 3,
    reason: string,
    priorityOverride?: PriorityLevel
  ): Grievance | null {
    const all = this.getAll();
    const grievance = all.find((g) => g.id.toLowerCase() === id.toLowerCase());
    if (!grievance) return null;

    grievance.status = 'escalated';
    grievance.isEscalated = true;
    grievance.escalationTier = tier;
    grievance.escalationReason = reason;
    if (priorityOverride) {
      grievance.priority = priorityOverride;
    }

    const tierLabel =
      tier === 3
        ? 'Tier 3 (Institutional Ombudsman)'
        : tier === 2
          ? 'Tier 2 (Head of Department / Dean)'
          : 'Tier 1 (Senior Authority Review)';

    grievance.timeline.push({
      id: `tl_${Date.now()}`,
      title: `Escalated to ${tierLabel}`,
      description: `Escalated by ${actorName}. Reason: ${reason}`,
      timestamp: new Date().toISOString(),
      actor: actorName,
      actorRole: 'authority',
      type: 'escalation',
    });

    storage.set(STORAGE_KEY, all);
    return grievance;
  }

  public static requestInfo(id: string, actorName: string, message: string): Grievance | null {
    const all = this.getAll();
    const grievance = all.find((g) => g.id.toLowerCase() === id.toLowerCase());
    if (!grievance) return null;

    grievance.status = 'information_requested';
    grievance.infoRequestedText = message;

    grievance.comments.push({
      id: `cmt_info_${Date.now()}`,
      authorId: 'authority',
      authorName: actorName,
      authorRole: 'authority',
      authorAvatar: '',
      content: `Clarification requested: ${message}`,
      timestamp: new Date().toISOString(),
    });

    grievance.timeline.push({
      id: `tl_${Date.now()}`,
      title: 'Information Requested from Student',
      description: `Authority request: "${message}"`,
      timestamp: new Date().toISOString(),
      actor: actorName,
      actorRole: 'authority',
      type: 'status_change',
    });

    storage.set(STORAGE_KEY, all);
    return grievance;
  }

  public static mergeDuplicate(
    id: string,
    primaryCaseId: string,
    actorName: string,
    note?: string
  ): Grievance | null {
    const all = this.getAll();
    const grievance = all.find((g) => g.id.toLowerCase() === id.toLowerCase());
    const primaryGrievance = all.find((g) => g.id.toLowerCase() === primaryCaseId.toLowerCase());
    if (!grievance || !primaryGrievance) return null;

    grievance.status = 'duplicate_closed';
    grievance.mergedIntoId = primaryCaseId;

    if (!primaryGrievance.duplicateOf) primaryGrievance.duplicateOf = [];
    primaryGrievance.duplicateOf.push(id);

    grievance.timeline.push({
      id: `tl_${Date.now()}`,
      title: 'Closed as Duplicate',
      description: `Merged into primary case #${primaryCaseId} by ${actorName}. ${note || ''}`,
      timestamp: new Date().toISOString(),
      actor: actorName,
      actorRole: 'authority',
      type: 'status_change',
    });

    storage.set(STORAGE_KEY, all);
    return grievance;
  }

  public static submitFeedback(id: string, feedback: FeedbackRating): Grievance | null {
    const all = this.getAll();
    const grievance = all.find((g) => g.id.toLowerCase() === id.toLowerCase());
    if (!grievance) return null;

    grievance.feedback = feedback;
    grievance.timeline.push({
      id: `tl_fb_${Date.now()}`,
      title: 'Student Feedback Submitted',
      description: `Rated ${feedback.rating}/5 stars. "${feedback.feedbackText}"`,
      timestamp: new Date().toISOString(),
      actor: grievance.studentName,
      actorRole: 'student',
      type: 'feedback',
    });

    storage.set(STORAGE_KEY, all);
    return grievance;
  }
}
