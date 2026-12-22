import React, { useState, useEffect, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  HelpCircle,
  CheckCircle2,
  Star,
  Clock,
  MessageSquare,
  SlidersHorizontal,
  Paperclip,
} from 'lucide-react';
import Layout from '../../components/Layout';
import { GrievanceService } from '../../services/grievanceService';
import { Grievance } from '../../types';
import { StatusBadge, PriorityBadge } from '../../components/common/Badge';
import { AIInsightCard } from '../../components/common/AIInsightCard';
import { Timeline } from '../../components/grievances/Timeline';
import { CommentThread } from '../../components/grievances/CommentThread';
import { EvidenceGallery } from '../../components/common/EvidenceGallery';
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const GrievanceDetails: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();

  const [grievance, setGrievance] = useState<Grievance | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [activeTab, setActiveTab] = useState<'timeline' | 'messages' | 'ai_insights' | 'evidence'>(
    'timeline'
  );

  useDocumentTitle(
    grievance ? `${grievance.trackingCode || grievance.id}` : 'Case Details',
    'View grievance status timeline, messages, and supporting evidence.'
  );

  const fetchGrievance = useCallback(async () => {
    if (!id) return;
    const item = (await GrievanceService.getByIdAsync(id)) || GrievanceService.getById(id);
    if (item) {
      setGrievance(item);
    } else {
      toast.error(`Case ${id} could not be found.`);
      navigate('/student/grievances');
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
          toast.error(`Case ${id} could not be found.`);
          navigate('/student/grievances');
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
      <Layout userRoleLabel="Student Portal">
        <LoadingSkeleton rows={6} />
      </Layout>
    );
  }

  const isResolved = grievance.status === 'resolved' || grievance.status === 'closed';
  const latestOfficialReply = [...grievance.comments]
    .reverse()
    .find((c) => !c.isInternalOnly && (c.authorRole === 'authority' || c.authorRole === 'admin'));
  const spineClass =
    grievance.slaBreached || grievance.priority === 'CRITICAL'
      ? 'border-l-4 border-l-status-danger'
      : grievance.priority === 'HIGH'
        ? 'border-l-4 border-l-status-warning'
        : 'border-l-4 border-l-student';

  return (
    <Layout userRoleLabel="Student Portal">
      <div className="flex flex-col gap-6 max-w-5xl mx-auto w-full">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-xs text-muted">
          <Link
            to="/student/grievances"
            className="hover:text-ink transition-colors inline-flex items-center gap-1 font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>All grievances</span>
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-mono font-medium text-ink">
            {grievance.trackingCode || grievance.id}
          </span>
        </div>

        {/* Case Docket Header */}
        <section className={`bg-surface border border-line ${spineClass} rounded-panel p-5 sm:p-6 flex flex-col gap-5`}>
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-line pb-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap text-xs text-muted mb-1">
                <span className="font-mono font-medium text-student">{grievance.id}</span>
                {grievance.trackingCode && (
                  <span className="font-mono">Tracking: {grievance.trackingCode}</span>
                )}
              </div>
              <h1 className="text-xl sm:text-2xl font-semibold text-ink">{grievance.title}</h1>
            </div>

            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <PriorityBadge priority={grievance.priority} size="md" />
              <StatusBadge status={grievance.status} size="md" />
            </div>
          </div>

          <p className="text-sm text-ink/90 leading-relaxed max-w-[68ch] whitespace-pre-wrap">
            {grievance.description}
          </p>

          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm pt-2">
            <div className="bg-canvas p-3 rounded-control border border-line">
              <dt className="text-xs text-muted">Assigned officer</dt>
              <dd className="font-medium text-ink mt-0.5">
                {grievance.assignedAuthorityName || 'Triage Officer'}
              </dd>
              <dd className="text-xs text-muted truncate">{grievance.department}</dd>
            </div>

            <div className="bg-canvas p-3 rounded-control border border-line">
              <dt className="text-xs text-muted">Location</dt>
              <dd className="font-medium text-ink mt-0.5 truncate">{grievance.location}</dd>
              <dd className="text-xs text-muted truncate">{grievance.category}</dd>
            </div>

            <div className="bg-canvas p-3 rounded-control border border-line">
              <dt className="text-xs text-muted">Filed</dt>
              <dd className="font-medium text-ink mt-0.5 tabular-nums">
                {grievance.createdAt.slice(0, 10)}
              </dd>
              <dd className="text-xs text-muted tabular-nums">
                {new Date(grievance.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </dd>
            </div>

            <div className="bg-canvas p-3 rounded-control border border-line">
              <dt className="text-xs text-muted">SLA deadline</dt>
              <dd
                className={`font-medium mt-0.5 tabular-nums ${
                  grievance.slaBreached ? 'text-status-danger' : 'text-status-warning'
                }`}
              >
                {grievance.slaBreached ? 'Breached' : grievance.slaDeadline.slice(0, 10)}
              </dd>
              <dd className="text-xs text-muted">Target response window</dd>
            </div>
          </dl>
        </section>

        {/* Action Banners */}
        {grievance.status === 'information_requested' && (
          <div className="bg-authority-tint border border-[#B5DFDC] rounded-panel p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <HelpCircle className="w-5 h-5 text-authority shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  Clarification requested by department
                </h2>
                <p className="text-sm text-ink/85 mt-1">
                  {grievance.infoRequestedText ||
                    'Please post a reply in the Messages tab to help resolve your case.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('messages')}
              className="px-4 py-2 bg-authority hover:bg-authority-hover text-surface rounded-control text-xs font-medium transition-colors shrink-0"
            >
              Reply in messages
            </button>
          </div>
        )}

        {isResolved && (
          <div className="bg-status-success-bg border border-status-success-border rounded-panel p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <CheckCircle2
                className="w-5 h-5 text-status-success shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-semibold text-ink">This case has been resolved</h2>
                <p className="text-sm text-ink/85 mt-1 leading-relaxed whitespace-pre-wrap">
                  {grievance.resolutionSummary ||
                    'The assigned department has completed remedial actions.'}
                </p>
                {latestOfficialReply && (
                  <div className="mt-2.5 p-3 rounded-control bg-surface border border-status-success-border/60 text-xs text-ink/90">
                    <span className="font-semibold text-ink block mb-1">
                      Official reply from {latestOfficialReply.authorName}:
                    </span>
                    <p className="whitespace-pre-wrap leading-relaxed">
                      {latestOfficialReply.content}
                    </p>
                  </div>
                )}
                {grievance.feedback && (
                  <p className="text-xs text-status-warning font-medium mt-2">
                    Your rating: {grievance.feedback.rating}/5 stars
                    {grievance.feedback.feedbackText ? ` — "${grievance.feedback.feedbackText}"` : ''}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {latestOfficialReply && (
                <button
                  type="button"
                  onClick={() => setActiveTab('messages')}
                  className="px-3 py-2 bg-surface hover:bg-subtle text-ink border border-line rounded-control text-xs font-medium transition-colors"
                >
                  View in messages
                </button>
              )}
              {!grievance.feedback && (
                <Link
                  to={`/student/rate/${grievance.id}`}
                  className="px-4 py-2.5 bg-status-success hover:bg-[#14532D] text-surface rounded-control text-xs font-medium transition-colors inline-flex items-center gap-1.5"
                >
                  <Star className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Rate resolution experience</span>
                </Link>
              )}
            </div>
          </div>
        )}

        {/* Underline Tabs */}
        <div
          role="tablist"
          aria-label="Case record sections"
          className="flex items-center gap-1 border-b border-line overflow-x-auto"
        >
          {[
            { key: 'timeline', label: 'Live Status Timeline', icon: Clock },
            {
              key: 'messages',
              label: `Messages (${grievance.comments.length})`,
              icon: MessageSquare,
            },
            { key: 'ai_insights', label: 'Advisory Triage', icon: SlidersHorizontal },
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
                    ? 'border-student text-student'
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
          {activeTab === 'timeline' && (
            <div className="flex flex-col gap-4">
              <h2 className="text-base font-semibold text-ink">Case activity log</h2>
              <Timeline events={grievance.timeline} />
            </div>
          )}

          {activeTab === 'messages' && (
            <div className="flex flex-col gap-4">
              <h2 className="text-base font-semibold text-ink">Case discussion</h2>
              <CommentThread
                grievanceId={grievance.id}
                comments={grievance.comments}
                onCommentAdded={fetchGrievance}
              />
            </div>
          )}

          {activeTab === 'ai_insights' && <AIInsightCard analysis={grievance.aiAnalysis} />}

          {activeTab === 'evidence' && (
            <div className="flex flex-col gap-4">
              <h2 className="text-base font-semibold text-ink">Supporting attachments</h2>
              <EvidenceGallery attachments={grievance.attachments} />
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default GrievanceDetails;
