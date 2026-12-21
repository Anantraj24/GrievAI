import React, { useState, useEffect, useId, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Upload, X, FileText, Image as ImageIcon, Send, Info, Sparkles } from 'lucide-react';
import Layout from '../../components/Layout';
import { useAuth } from '../../context/AuthContext';
import { GrievanceService } from '../../services/grievanceService';
import { AdminService } from '../../services/adminService';
import { AIAnalysisResult, Category } from '../../types';
import { AIInsightCard } from '../../components/common/AIInsightCard';
import { Button } from '../../components/ui/Button';
import { FormField, inputBaseClass, selectBaseClass } from '../../components/ui/FormControls';
import { useToast } from '../../context/ToastContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

const MAX_FILE_BYTES = 10 * 1024 * 1024;

const FALLBACK_CATEGORIES = [
  'Estate & Campus Facilities',
  'Academic Affairs',
  'IT & Digital Services',
  'Hostel & Residence',
  'Campus Safety & Harassment',
  'Finance & Accounts',
];

const SubmitGrievance: React.FC = () => {
  useDocumentTitle('File a grievance', 'Submit an institutional grievance with supporting evidence.');
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();

  const titleId = useId();
  const descId = useId();
  const locationId = useId();
  const categoryId = useId();
  const fileInputId = useId();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [attachments, setAttachments] = useState<
    Array<{ name: string; size: string; type: string; url: string }>
  >([]);
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [liveAnalysis, setLiveAnalysis] = useState<AIAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isRunningAiPreview, setIsRunningAiPreview] = useState(false);
  const aiAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let cancelled = false;
    AdminService.getCategoriesAsync()
      .then((cats) => {
        if (!cancelled && Array.isArray(cats)) {
          setCategories(cats);
        }
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced honest preliminary rule-based preview from backend (with AbortController cancellation)
  useEffect(() => {
    const trimmed = description.trim();
    if (trimmed.length < 15) {
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setIsAnalyzing(true);
      const matchedCat = categories.find(
        (c) => c.id === selectedCategory || c.name === selectedCategory
      );
      GrievanceService.previewTriageAsync(
        {
          title: title.trim() || undefined,
          description: trimmed,
          location: location.trim() || undefined,
          category_id:
            matchedCat && /^[0-9a-f-]{36}$/i.test(matchedCat.id) ? matchedCat.id : undefined,
          use_ai: false,
        },
        controller.signal
      )
        .then((res) => {
          if (!controller.signal.aborted) {
            setLiveAnalysis(res);
          }
        })
        .catch(() => {
          // Ignore aborted requests cleanly
        })
        .finally(() => {
          if (!controller.signal.aborted) setIsAnalyzing(false);
        });
    }, 450);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [title, description, location, selectedCategory, categories]);

  const handleRunLiveAiPreview = async () => {
    const trimmed = description.trim();
    if (trimmed.length < 15) return;

    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;

    setIsRunningAiPreview(true);
    try {
      const matchedCat = categories.find(
        (c) => c.id === selectedCategory || c.name === selectedCategory
      );
      const res = await GrievanceService.previewTriageAsync(
        {
          title: title.trim() || undefined,
          description: trimmed,
          location: location.trim() || undefined,
          category_id:
            matchedCat && /^[0-9a-f-]{36}$/i.test(matchedCat.id) ? matchedCat.id : undefined,
          use_ai: true,
        },
        controller.signal
      );
      if (!controller.signal.aborted) {
        setLiveAnalysis(res);
        if (res.fallback) {
          toast.info('Ollama unavailable; preliminary rule suggestion applied.');
        } else {
          toast.success('Live Ollama (llama3) preview updated.');
        }
      }
    } catch {
      // Canceled or failed cleanly
    } finally {
      if (!controller.signal.aborted) setIsRunningAiPreview(false);
    }
  };

  const shownAnalysis = description.trim().length >= 15 ? liveAnalysis : null;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      toast.error(`${file.name} exceeds the 10 MB upload limit.`);
      e.target.value = '';
      return;
    }

    const newAtt = {
      name: file.name,
      size: `${Math.max(0.1, file.size / (1024 * 1024)).toFixed(1)} MB`,
      type: file.type || 'application/octet-stream',
      url: file.type.startsWith('image/') ? URL.createObjectURL(file) : '',
    };
    setAttachments((prev) => [...prev, newAtt]);
    setUploadedFiles((prev) => [...prev, file]);
    toast.info(`Attached ${file.name}.`);
    e.target.value = '';
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => {
      const target = prev[index];
      if (target?.url.startsWith('blob:')) {
        URL.revokeObjectURL(target.url);
      }
      return prev.filter((_, i) => i !== index);
    });
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) {
      toast.warning('Provide a description of the issue before submitting.');
      return;
    }

    setIsSubmitting(true);
    try {
      const matchedCategory = categories.find(
        (c) => c.id === selectedCategory || c.name === selectedCategory
      );

      let created = await GrievanceService.createAsync({
        title: title.trim() || undefined,
        description: description.trim(),
        location: location.trim() || 'Campus Facilities',
        category_id:
          matchedCategory && /^[0-9a-f-]{36}$/i.test(matchedCategory.id)
            ? matchedCategory.id
            : undefined,
        is_anonymous: isAnonymous,
      });

      if (!created) {
        created = GrievanceService.create({
          title: title.trim() || undefined,
          description: description.trim(),
          location: location.trim() || 'Campus Facilities',
          category: matchedCategory?.name || selectedCategory || undefined,
          studentId: user?.id || 'usr_student_01',
          studentName: isAnonymous ? 'Anonymous Student' : user?.name || 'Student',
          studentEmail: user?.email || 'student@institution.edu',
          attachments,
        });
      }

      if (created?.id && uploadedFiles.length > 0) {
        const uploadResults = await Promise.allSettled(
          uploadedFiles.map((f) => GrievanceService.uploadEvidenceAsync(created!.id, f))
        );
        const failed = uploadResults.filter((r) => r.status === 'rejected').length;
        if (failed > 0) {
          toast.warning(
            `Case recorded, but ${failed} attachment(s) could not upload. You can retry from the case page.`
          );
        }
      }

      toast.success(`Grievance ${created.trackingCode || created.id} recorded.`);
      navigate('/student/success', { state: { grievance: created } });
    } catch {
      toast.error('Unable to submit grievance right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const categoryOptions =
    categories.length > 0
      ? categories.map((c) => ({ value: c.id, label: c.name }))
      : FALLBACK_CATEGORIES.map((name) => ({ value: name, label: name }));

  return (
    <Layout userRoleLabel="Student Portal">
      <div className="flex flex-col gap-6 max-w-6xl mx-auto w-full">
        <div>
          <h1>File an Institutional Grievance</h1>
          <p className="text-sm text-muted mt-1 max-w-[65ch]">
            Describe the academic, facility, IT, hostel, or financial issue clearly. Triage will
            assign a category, priority, and target resolution deadline.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-surface border border-line rounded-panel p-5 sm:p-6 flex flex-col gap-5"
          >
            <FormField
              id={titleId}
              label="Case headline"
              hint="Optional — generated from your description if left blank."
            >
              <input
                id={titleId}
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. AC leaking water in Lab 402 onto computer desks"
                className={inputBaseClass}
              />
            </FormField>

            <FormField
              id={descId}
              label="Detailed description"
              required
              rightSlot={
                isAnalyzing ? (
                  <span className="text-xs text-student">Updating triage preview...</span>
                ) : null
              }
            >
              <textarea
                id={descId}
                required
                rows={6}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened in detail, including time of incident, equipment or courses affected, and any safety hazards..."
                className={`${inputBaseClass} resize-y leading-relaxed`}
              />
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField id={locationId} label="Campus location">
                <input
                  id={locationId}
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. Academic Block 4, Lab 402"
                  className={inputBaseClass}
                />
              </FormField>

              <FormField id={categoryId} label="Category">
                <select
                  id={categoryId}
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className={selectBaseClass}
                >
                  <option value="">Auto-detect from description</option>
                  {categoryOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>

            {/* Anonymous toggle */}
            <label className="flex items-start gap-2.5 p-3 rounded-control bg-canvas border border-line cursor-pointer text-sm">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(e) => setIsAnonymous(e.target.checked)}
                className="mt-0.5 rounded border-line-strong text-student focus:ring-student"
              />
              <span>
                <span className="font-medium text-ink block">Submit anonymously</span>
                <span className="text-xs text-muted">
                  Hides your name and email from non-staff views while keeping status tracking active.
                </span>
              </span>
            </label>

            {/* File Attachments */}
            <div className="flex flex-col gap-2">
              <label htmlFor={fileInputId} className="text-sm font-medium text-ink">
                Photo evidence and documents (optional)
              </label>

              <label
                htmlFor={fileInputId}
                className="border border-dashed border-line-strong hover:border-student bg-canvas hover:bg-subtle/50 rounded-panel p-5 flex flex-col items-center justify-center text-center cursor-pointer transition-colors"
              >
                <input
                  id={fileInputId}
                  type="file"
                  onChange={handleFileUpload}
                  className="sr-only"
                  accept="image/*,.pdf,.doc,.docx"
                />
                <Upload className="w-5 h-5 text-muted mb-2" aria-hidden="true" />
                <span className="text-sm font-medium text-ink">
                  Choose a photo or document to attach
                </span>
                <span className="text-xs text-muted mt-0.5">
                  JPG, PNG, WEBP, PDF, or DOCX up to 10 MB
                </span>
              </label>

              {attachments.length > 0 && (
                <ul className="flex flex-col gap-2 mt-1">
                  {attachments.map((att, i) => (
                    <li
                      key={`${att.name}-${i}`}
                      className="flex items-center justify-between gap-3 px-3 py-2 bg-canvas border border-line rounded-control text-sm"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        {att.type.startsWith('image/') ? (
                          <ImageIcon className="w-4 h-4 text-student shrink-0" aria-hidden="true" />
                        ) : (
                          <FileText className="w-4 h-4 text-student shrink-0" aria-hidden="true" />
                        )}
                        <span className="font-medium text-ink truncate">{att.name}</span>
                        <span className="text-xs text-muted tabular-nums shrink-0">
                          ({att.size})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => removeAttachment(i)}
                        aria-label={`Remove ${att.name}`}
                        className="text-muted hover:text-status-danger p-1 rounded-control"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 pt-4 border-t border-line">
              <Link
                to="/student/dashboard"
                className="text-sm font-medium text-muted hover:text-ink transition-colors"
              >
                Cancel
              </Link>

              <Button
                type="submit"
                loading={isSubmitting}
                loadingLabel="Submitting grievance..."
                disabled={!description.trim()}
              >
                <Send className="w-4 h-4 inline mr-1.5" aria-hidden="true" />
                Submit Grievance Docket
              </Button>
            </div>
          </form>

          {/* Live Triage Preview */}
          <aside className="lg:col-span-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-sm font-semibold text-ink">
                  {shownAnalysis?.previewMode === 'ollama_live'
                    ? 'Live Ollama preview'
                    : 'Preliminary rule-based suggestion'}
                </h2>
                <p className="text-[11px] text-muted">
                  Full Ollama + BGE-M3 analysis runs asynchronously after submission.
                </p>
              </div>
              {description.trim().length >= 15 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={isRunningAiPreview}
                  loadingLabel="Querying Ollama..."
                  onClick={handleRunLiveAiPreview}
                >
                  <Sparkles className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                  Run Ollama AI preview
                </Button>
              )}
            </div>

            {shownAnalysis ? (
              <div className="flex flex-col gap-4 animate-panel-enter">
                <AIInsightCard analysis={shownAnalysis} />

                {shownAnalysis.similarGrievances.length > 0 && (
                  <div className="bg-status-warning-bg border border-status-warning-border rounded-panel p-4 flex flex-col gap-1.5">
                    <div className="flex items-center gap-2 text-status-warning text-xs font-semibold">
                      <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Similar report already active</span>
                    </div>
                    <p className="text-xs text-ink/85 leading-relaxed">
                      Case <span className="font-mono">{shownAnalysis.similarGrievances[0].id}</span>{' '}
                      covers a closely related issue in this area. Submitting will still register your
                      docket and flag it for linked resolution.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-surface border border-dashed border-line rounded-panel p-8 flex flex-col items-center justify-center text-center gap-2 min-h-[260px]">
                <h3 className="text-sm font-semibold text-ink">Triage preview awaits input</h3>
                <p className="text-xs text-muted max-w-xs leading-relaxed">
                  Enter at least 16 characters in the description to preview the predicted
                  department, urgency level, and similar open cases.
                </p>
              </div>
            )}
          </aside>
        </div>
      </div>
    </Layout>
  );
};

export default SubmitGrievance;
