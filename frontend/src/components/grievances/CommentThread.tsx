import React, { useId, useState } from 'react';
import { Lock, Send } from 'lucide-react';
import { Comment, UserRole } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { GrievanceService } from '../../services/grievanceService';
import { useToast } from '../../context/ToastContext';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { inputBaseClass } from '../ui/FormControls';

interface CommentThreadProps {
  grievanceId: string;
  comments: Comment[];
  onCommentAdded?: () => void;
  allowInternalNotes?: boolean;
}

export const CommentThread: React.FC<CommentThreadProps> = ({
  grievanceId,
  comments,
  onCommentAdded,
  allowInternalNotes = false,
}) => {
  const inputId = useId();
  const { user, userRole } = useAuth();
  const [content, setContent] = useState('');
  const [isInternal, setIsInternal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const toast = useToast();

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = content.trim();
    if (!trimmed || !user) return;

    setIsSubmitting(true);
    try {
      const apiRes = await GrievanceService.addCommentAsync(grievanceId, trimmed, isInternal);
      if (!apiRes) {
        GrievanceService.addComment(
          grievanceId,
          user.id,
          user.name,
          user.role as UserRole,
          user.avatar,
          trimmed,
          isInternal
        );
      }
      setContent('');
      setIsInternal(false);
      toast.success(isInternal ? 'Internal note saved to case.' : 'Message posted to case thread.');
      if (onCommentAdded) onCommentAdded();
    } catch {
      toast.error('Unable to post message. Please check your connection and try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const visibleComments = allowInternalNotes
    ? comments
    : comments.filter((c) => !c.isInternalOnly);

  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-3 max-h-[440px] overflow-y-auto pr-1">
        {visibleComments.length === 0 ? (
          <div className="text-center py-8 px-4 text-sm text-muted bg-subtle/50 rounded-panel border border-line">
            No messages have been posted yet. Add a case update or question below.
          </div>
        ) : (
          visibleComments.map((cmt) => {
            const isMe = user?.id === cmt.authorId;
            return (
              <div
                key={cmt.id}
                className={`p-4 rounded-panel border flex flex-col gap-2 ${
                  cmt.isInternalOnly
                    ? 'bg-status-warning-bg/70 border-status-warning-border'
                    : isMe
                      ? 'bg-student-tint/35 border-[#C7D7F6]'
                      : 'bg-canvas border-line'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <Avatar
                      name={cmt.authorName}
                      src={cmt.authorAvatar}
                      size="xs"
                      tone={cmt.authorRole === 'authority' ? 'authority' : cmt.authorRole === 'admin' ? 'admin' : 'student'}
                    />
                    <span className="text-sm font-medium text-ink">{cmt.authorName}</span>
                    <span className="text-xs px-2 py-0.5 rounded-tag bg-subtle border border-line text-muted capitalize">
                      {cmt.authorRole}
                    </span>
                    {cmt.isInternalOnly && (
                      <span className="text-xs px-2 py-0.5 rounded-tag bg-status-warning-bg border border-status-warning-border text-status-warning font-medium inline-flex items-center gap-1">
                        <Lock className="w-3 h-3" aria-hidden="true" />
                        Internal note
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted tabular-nums">
                    {new Date(cmt.timestamp).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <p className="text-sm text-ink leading-relaxed whitespace-pre-wrap pl-8 max-w-[68ch]">
                  {cmt.content}
                </p>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={handlePost} className="flex flex-col gap-3 pt-3 border-t border-line">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={inputId} className="text-sm font-medium text-ink">
            {isInternal ? 'Internal staff note' : 'Case message'}
          </label>
          <textarea
            id={inputId}
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              isInternal
                ? 'Add an internal note visible only to authority officers and administrators...'
                : 'Write an update, clarification, or response for this case...'
            }
            required
            className={`${inputBaseClass} resize-y`}
          />
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          {allowInternalNotes && (userRole === 'authority' || userRole === 'admin') ? (
            <label className="flex items-center gap-2 text-sm text-muted cursor-pointer hover:text-ink select-none">
              <input
                type="checkbox"
                checked={isInternal}
                onChange={(e) => setIsInternal(e.target.checked)}
                className="rounded border-line-strong text-authority focus:ring-authority"
              />
              <span className="inline-flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-status-warning" aria-hidden="true" />
                Mark as internal note
              </span>
            </label>
          ) : (
            <div />
          )}

          <Button
            type="submit"
            tone={isInternal ? 'admin' : 'student'}
            size="sm"
            loading={isSubmitting}
            loadingLabel="Posting..."
            disabled={!content.trim()}
          >
            <Send className="w-3.5 h-3.5 inline mr-1.5" aria-hidden="true" />
            {isInternal ? 'Save internal note' : 'Send message'}
          </Button>
        </div>
      </form>
    </div>
  );
};
