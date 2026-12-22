import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Wrench,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Copy,
  FileEdit,
  FileText,
  MessageSquare,
  Clock,
  Paperclip,
} from 'lucide-react';
import AuthorityLayout from '../../components/AuthorityLayout';
import { useAuth } from '../../context/AuthContext';
import { GrievanceService, isBackendGrievanceId } from '../../services/grievanceService';
import { Grievance, GrievanceStatus } from '../../types';
import { StatusBadge, PriorityBadge } from '../../components/common/Badge';
import { AIInsightCard } from '../../components/common/AIInsightCard';
import { Timeline } from '../../components/grievances/Timeline';
import { CommentThread } from '../../components/grievances/CommentThread';
import { EvidenceGallery } from '../../components/common/EvidenceGallery';
import { AIDraftEditor } from '../../components/grievances/AIDraftEditor';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { Button } from '../../components/ui/Button';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const Workspace: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();

  const [grievance, setGrievance] = useState<Grievance | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [activeTab, setActiveTab] = useState<
    'overview' | 'ai_draft' | 'timeline' | 'messages' | 'evidence'
  >('overview');

  useDocumentTitle(
    grievance ? `Case ${grievance.trackingCode || grievance.id}` : 'Authority Case Workspace',
    'Review student complaint, triage metadata, and dispatch resolution.'
  );

  const fetchGrievance = useCallback(async () => {
    if (!id) return;
    const item = (await GrievanceService.getByIdAsync(id)) || GrievanceService.getById(id);
    if (item) {
      setGrievance(item);
    } else {
      toast.error(`Case ${id} was not found.`);
      navigate('/authority/queue');
    }
  }, [id, navigate, toast]);

  useEffect(() => {
    let cancelled = false;
    if (!id) return;
    GrievanceService.getByIdAsync(id)
      .then((liveItem) => {
        if (cancelled) return;
        const item = liveItem || GrievanceService.getById(id);
        if (item) {
          setGrievance(item);
        } else {
          toast.error(`Case ${id} was not found.`);
          navigate('/authority/queue');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, navigate, toast]);

  if (loading || !grievance) {
    return (
      <AuthorityLayout>
        <LoadingSkeleton rows={6} />
      </AuthorityLayout>
    );
  }

  const handleStatusChange = async (newStatus: GrievanceStatus) => {
    if (!grievance || !user) return;
    setStatusUpdating(true);
    try {
      if (isBackendGrievanceId(grievance.id)) {
        const ok = await GrievanceService.updateStatusAsync(
          grievance.id,
          newStatus,
          `Status updated to ${newStatus} by ${user.name}`
        );
        if (!ok) {
          toast.error(
            GrievanceService.getLastError() || 'Unable to update case status on the server.'
          );
          return;
        }
      } else {
        GrievanceService.updateStatus(grievance.id, newStatus, user.name, 'authority');
      }
      toast.success(`Case status updated to ${newStatus.replace(/_/g, ' ').toUpperCase()}.`);
      await fetchGrievance();
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleApproveDraft = async (finalDraft: string) => {
    if (!grievance || !user) return;
    setStatusUpdating(true);
    try {
      if (isBackendGrievanceId(grievance.id)) {
        const ok = await GrievanceService.resolveAsync(
          grievance.id,
          user.name,
          'Approved official response dispatched to student.',
          grievance.category,
          finalDraft
        );
        if (!ok) {
          toast.error(
            GrievanceService.getLastError() ||
              'Failed to send response and mark case resolved on the server.'
          );
          return;
        }
      } else {
        GrievanceService.resolve(
          grievance.id,
          user.name,
          'Approved official response dispatched to student.',
          grievance.category,
          finalDraft
        );
      }
      toast.success('Official reply sent to student and case marked RESOLVED.');
      await fetchGrievance();
      setActiveTab('messages');
    } finally {
      setStatusUpdating(false);
    }
  };

  const spineClass =
    grievance.slaBreached || grievance.priority === 'CRITICAL'
      ? 'border-l-4 border-l-status-danger'
      : grievance.priority === 'HIGH'
        ? 'border-l-4 border-l-status-warning'
        : 'border-l-4 border-l-authority';

  return (
    <AuthorityLayout>
      <div className="flex flex-col gap-6 max-w-6xl mx-auto w-full">
        {/* Breadcrumb */}
        <div className="flex items-center justify-between flex-wrap gap-2 text-xs text-muted">
          <Link
            to="/authority/queue"
            className="hover:text-ink transition-colors inline-flex items-center gap-1 font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to queue</span>
          </Link>
          <div className="flex items-center gap-2">
            <span>Authority Review Mode</span>
            <span aria-hidden="true">/</span>
            <span className="font-mono font-medium text-authority">
              {grievance.trackingCode || grievance.id}
            </span>
          </div>
        </div>

        {/* Case Header & Toolbar */}
        <section
          className={`bg-surface border border-line ${spineClass} rounded-panel p-5 sm:p-6 flex flex-col gap-5`}
        >
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-line pb-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap text-xs text-muted mb-1">
                <span className="font-mono font-medium text-authority">{grievance.id}</span>
                <span>{grievance.studentName}</span>
                <span className="text-muted">({grievance.studentEmail})</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold text-ink">{grievance.title}</h1>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <PriorityBadge priority={grievance.priority} size="md" />
              <StatusBadge status={grievance.status} size="md" />
            </div>
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2 flex-wrap">
              {grievance.status !== 'in_progress' && grievance.status !== 'resolved' && (
                <Button
                  size="sm"
                  tone="student"
                  loading={statusUpdating}
                  onClick={() => handleStatusChange('in_progress')}
                >
                  <Wrench className="w-3.5 h-3.5 inline mr-1.5" aria-hidden="true" />
                  Mark In Progress
                </Button>
              )}

              <Link
                to={`/authority/workspace/${grievance.id}/resolve`}
                className="min-h-[36px] px-3 py-1.5 rounded-control bg-status-success hover:bg-[#14532D] text-surface text-xs font-medium transition-colors inline-flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Resolve Case</span>
              </Link>

              <Link
                to={`/authority/workspace/${grievance.id}/escalate`}
                className="min-h-[36px] px-3 py-1.5 rounded-control bg-status-danger-bg hover:bg-[#FEE2E2] text-status-danger border border-status-danger-border text-xs font-medium transition-colors inline-flex items-center gap-1.5"
              >
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Escalate Tier</span>
              </Link>

              <Link
                to={`/authority/request-info?id=${grievance.id}`}
                className="min-h-[36px] px-3 py-1.5 rounded-control bg-canvas hover:bg-subtle text-ink border border-line text-xs font-medium transition-colors inline-flex items-center gap-1.5"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Request Clarification</span>
              </Link>

              <Link
                to={`/authority/workspace/${grievance.id}/duplicate`}
                className="min-h-[36px] px-3 py-1.5 rounded-control bg-canvas hover:bg-subtle text-ink border border-line text-xs font-medium transition-colors inline-flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Duplicate Check</span>
              </Link>
            </div>

            <Button tone="authority" size="sm" onClick={() => setActiveTab('ai_draft')}>
              <FileEdit className="w-3.5 h-3.5 inline mr-1.5" aria-hidden="true" />
              Draft Official Reply
            </Button>
          </div>
        </section>

        {/* Underline Tabs */}
        <div
          role="tablist"
          aria-label="Workspace sections"
          className="flex items-center gap-1 border-b border-line overflow-x-auto"
        >
          {[
            { key: 'overview', label: 'Complaint Overview', icon: FileText },
            { key: 'ai_draft', label: 'Response Draft', icon: FileEdit },
            {
              key: 'messages',
              label: `Messages & Notes (${grievance.comments.length})`,
              icon: MessageSquare,
            },
            { key: 'timeline', label: 'Audit Trail', icon: Clock },
            {
              key: 'evidence',
              label: `Evidence (${grievance.attachments.length})`,
              icon: Paperclip,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key as typeof activeTab)}
                className={`px-4 py-2.5 text-sm font-medium whitespace-nowrap border-b-2 transition-colors inline-flex items-center gap-2 -mb-px ${
                  active
                    ? 'border-authority text-authority'
                    : 'border-transparent text-muted hover:text-ink'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Tab Contents */}
        <div className="bg-surface border border-line rounded-panel p-5 sm:p-6">
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-6 flex flex-col gap-4">
                <div className="bg-canvas border border-line rounded-control p-4 flex flex-col gap-2">
                  <span className="text-xs font-medium text-muted">Student statement</span>
                  <p className="text-sm text-ink leading-relaxed whitespace-pre-wrap max-w-[68ch]">
                    {grievance.description}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div className="bg-canvas p-3.5 rounded-control border border-line">
                    <dt className="text-xs text-muted">Campus location</dt>
                    <dd className="font-medium text-ink mt-1">{grievance.location}</dd>
                  </div>
                  <div className="bg-canvas p-3.5 rounded-control border border-line">
                    <dt className="text-xs text-muted">Target SLA</dt>
                    <dd className="font-mono font-medium text-status-warning mt-1 tabular-nums">
                      {grievance.slaDeadline.slice(0, 10)}
                    </dd>
                  </div>
                </dl>

                {grievance.attachments.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h3 className="text-sm font-semibold text-ink">Attached evidence</h3>
                    <EvidenceGallery attachments={grievance.attachments} />
                  </div>
                )}
              </div>

              <div className="lg:col-span-6">
                <AIInsightCard analysis={grievance.aiAnalysis} />
              </div>
            </div>
          )}

          {activeTab === 'ai_draft' && (
            <AIDraftEditor
              grievance={grievance}
              onApproveAndSend={handleApproveDraft}
              isSubmitting={statusUpdating}
            />
          )}

          {activeTab === 'messages' && (
            <div className="flex flex-col gap-4">
              <h2 className="text-base font-semibold text-ink">
                Case communication and internal notes
              </h2>
              <CommentThread
                grievanceId={grievance.id}
                comments={grievance.comments}
                onCommentAdded={fetchGrievance}
                allowInternalNotes={true}
              />
            </div>
          )}

          {activeTab === 'timeline' && (
            <div className="flex flex-col gap-4">
              <h2 className="text-base font-semibold text-ink">Audit trail</h2>
              <Timeline events={grievance.timeline} />
            </div>
          )}

          {activeTab === 'evidence' && (
            <div className="flex flex-col gap-4">
              <h2 className="text-base font-semibold text-ink">Uploaded proof and documents</h2>
              <EvidenceGallery attachments={grievance.attachments} />
            </div>
          )}
        </div>
      </div>
    </AuthorityLayout>
  );
};

export default Workspace;
