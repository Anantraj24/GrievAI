import { describe, expect, it } from 'vitest';
import {
  mapBackendGrievance,
  planStatusTransitions,
} from '../services/grievanceService';

describe('planStatusTransitions', () => {
  it('plans intermediate steps from SUBMITTED and PENDING_REVIEW to RESOLVED', () => {
    expect(planStatusTransitions('SUBMITTED', 'RESOLVED')).toEqual([
      'ASSIGNED',
      'IN_PROGRESS',
      'RESOLVED',
    ]);
    expect(planStatusTransitions('PENDING_REVIEW', 'RESOLVED')).toEqual([
      'ASSIGNED',
      'IN_PROGRESS',
      'RESOLVED',
    ]);
  });

  it('plans ASSIGNED -> IN_PROGRESS -> RESOLVED cleanly', () => {
    expect(planStatusTransitions('ASSIGNED', 'RESOLVED')).toEqual([
      'IN_PROGRESS',
      'RESOLVED',
    ]);
    expect(planStatusTransitions('IN_PROGRESS', 'RESOLVED')).toEqual(['RESOLVED']);
    expect(planStatusTransitions('RESOLVED', 'RESOLVED')).toEqual([]);
  });

  it('plans paths for NEEDS_INFORMATION and ESCALATED', () => {
    expect(planStatusTransitions('SUBMITTED', 'NEEDS_INFORMATION')).toEqual([
      'PENDING_REVIEW',
      'NEEDS_INFORMATION',
    ]);
    expect(planStatusTransitions('PENDING_REVIEW', 'ESCALATED')).toEqual([
      'ASSIGNED',
      'ESCALATED',
    ]);
  });
});

describe('mapBackendGrievance', () => {
  it('maps rawStatus, resolutionSummary, and public staff comments cleanly', () => {
    const mapped = mapBackendGrievance({
      id: '11111111-1111-4111-8111-111111111111',
      grievance_code: 'GRV-2026-0099',
      title: 'Lab AC leak',
      description: 'Water dripping',
      status: 'RESOLVED',
      priority: 'HIGH',
      status_history: [
        {
          id: 'h1',
          new_status: 'IN_PROGRESS',
          reason: 'Technician dispatched',
          created_at: '2026-12-22T01:00:00Z',
        },
        {
          id: 'h2',
          new_status: 'RESOLVED',
          reason: 'Condensate pipe cleared and tested.',
          created_at: '2026-12-22T02:00:00Z',
        },
      ],
      comments: [
        {
          id: 'c1',
          author_id: 'auth1',
          author_name: 'Dr. Anindya Kumar Biswas',
          author_role: 'authority',
          content: 'Dear student, AC pipe issue has been fixed.',
          is_internal_only: false,
          created_at: '2026-12-22T02:01:00Z',
        },
      ],
    });

    expect(mapped.status).toBe('resolved');
    expect(mapped.rawStatus).toBe('RESOLVED');
    expect(mapped.resolutionSummary).toBe('Condensate pipe cleared and tested.');
    expect(mapped.comments).toHaveLength(1);
    expect(mapped.comments[0].content).toContain('AC pipe issue has been fixed.');
  });
});
