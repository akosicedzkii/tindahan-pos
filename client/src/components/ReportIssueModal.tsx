import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, MessageSquareWarning } from 'lucide-react';
import { api } from '../api';
import type { IssueReport } from '../types';
import { Modal } from './Modal';

interface ReportIssueModalProps {
  open: boolean;
  onClose: () => void;
}

const ISSUE_CATEGORIES = ['Bug', 'Scanner', 'Inventory/POS', 'Utang', 'Feature Request', 'Other'];

export function ReportIssueModal({ open, onClose }: ReportIssueModalProps) {
  const [tab, setTab] = useState<'submit' | 'history'>('submit');
  const [category, setCategory] = useState('Bug');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [myIssues, setMyIssues] = useState<IssueReport[]>([]);

  const loadIssues = useCallback(() => {
    api.issues
      .list()
      .then(setMyIssues)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setSuccessMsg(null);
      loadIssues();
    }
  }, [open, loadIssues]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await api.issues.create({
        category,
        subject: subject.trim(),
        description: description.trim(),
      });
      setSubject('');
      setDescription('');
      setSuccessMsg('Issue reported! The admin will review and respond.');
      loadIssues();
      setTab('history');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Report an Issue" maxWidthClass="max-w-lg">
      <div className="space-y-4">
        <div className="grid grid-cols-2 rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] p-1">
          <button
            type="button"
            onClick={() => setTab('submit')}
            className={`pressable min-h-[38px] rounded-lg text-xs font-bold ${
              tab === 'submit'
                ? 'bg-[#142620] text-white'
                : 'text-[#5A6B64] hover:text-[#142620]'
            }`}
          >
            New Report
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`pressable min-h-[38px] rounded-lg text-xs font-bold ${
              tab === 'history'
                ? 'bg-[#142620] text-white'
                : 'text-[#5A6B64] hover:text-[#142620]'
            }`}
          >
            My Reports ({myIssues.length})
          </button>
        </div>

        {successMsg && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-xl border border-[#0D7A5F]/25 bg-[#ECFDF5] px-3.5 py-2.5 text-xs font-semibold text-[#0D7A5F]"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {tab === 'submit' ? (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="issue-cat" className="mb-1 block text-sm font-semibold text-[#142620]">
                Category
              </label>
              <select
                id="issue-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] bg-white px-3.5 text-sm"
              >
                {ISSUE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="issue-subj" className="mb-1 block text-sm font-semibold text-[#142620]">
                Subject <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="issue-subj"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Barcode scanner not focusing"
                className="min-h-[48px] w-full rounded-xl border border-[#DCD7CD] px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="issue-desc" className="mb-1 block text-sm font-semibold text-[#142620]">
                Details <span className="text-[#B91C1C]">*</span>
              </label>
              <textarea
                id="issue-desc"
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what happened and what device you are using..."
                className="w-full rounded-xl border border-[#DCD7CD] p-3.5 text-sm"
              />
            </div>

            {errorMsg && (
              <p role="alert" className="text-sm font-medium text-[#B91C1C]">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="pressable min-h-[48px] w-full rounded-xl bg-[#0D7A5F] px-4 text-sm font-bold text-white hover:bg-[#0A624C] disabled:opacity-50"
            >
              {submitting ? 'Sending...' : 'Send Report'}
            </button>
          </form>
        ) : myIssues.length === 0 ? (
          <div className="rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] p-6 text-center text-sm text-[#5A6B64]">
            <MessageSquareWarning className="mx-auto mb-2 h-6 w-6 text-[#7C8B85]" />
            You haven&apos;t submitted any issue reports yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {myIssues.map((issue) => (
              <div key={issue.id} className="rounded-xl border border-[#DCD7CD] bg-[#FAF8F4] p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-semibold text-[#5A6B64]">
                      {issue.category} · {issue.created_at.slice(0, 16)}
                    </span>
                    <h3 className="text-sm font-bold text-[#142620]">{issue.subject}</h3>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold uppercase ${
                      issue.status === 'resolved'
                        ? 'bg-emerald-100 text-[#0D7A5F]'
                        : issue.status === 'in_progress'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-[#C25E00]'
                    }`}
                  >
                    {issue.status.replace('_', ' ')}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-[#5A6B64]">{issue.description}</p>
                {issue.admin_note && (
                  <div className="mt-2.5 rounded-lg border border-[#0D7A5F]/20 bg-white p-2.5 text-xs">
                    <span className="font-bold text-[#0D7A5F]">Admin response: </span>
                    <span className="text-[#142620]">{issue.admin_note}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
