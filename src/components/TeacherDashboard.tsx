import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Plus, Search, X } from 'lucide-react';
import { INITIAL_ATTENTION_SERIES } from '../data/seedData';
import {
  ContractState,
  Lecture,
  StudentRosterRow,
  VALIDATION_LIMITS,
} from '../types/lms';
import { shortenHash } from '../utils/proofCrypto';

interface TeacherDashboardProps {
  roster: StudentRosterRow[];
  contractState: ContractState;
  lectures: Lecture[];
  onPublishLecture: (lecture: Omit<Lecture, 'id' | 'createdBy' | 'merkleRootSeed' | 'thumbnailUrl'>) => void;
  onUpdateThreshold: (nextThreshold: number) => void;
  isTeacherVerified: boolean;
}

export function TeacherDashboard({
  roster,
  contractState,
  lectures,
  onPublishLecture,
  onUpdateThreshold,
}: TeacherDashboardProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [cohortFilter, setCohortFilter] = useState<'All' | 'Section A' | 'Section B' | 'Section C'>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Verified' | 'Partial' | 'Attention Risk'>('All');
  const [publishOpen, setPublishOpen] = useState(false);

  // Publish Lecture Form State
  const [title, setTitle] = useState('');
  const [speaker, setSpeaker] = useState('');
  const [courseCode, setCourseCode] = useState('CS-412');
  const [format, setFormat] = useState<'Lecture' | 'Podcast'>('Lecture');
  const [durationSec, setDurationSec] = useState(180);
  const [rewardPoolAttn, setRewardPoolAttn] = useState(60);
  const [summary, setSummary] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roster.filter((row) => {
      if (cohortFilter !== 'All' && row.cohort !== cohortFilter) return false;
      if (statusFilter !== 'All' && row.proofStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        row.studentName.toLowerCase().includes(q) ||
        row.walletAddress.toLowerCase().includes(q) ||
        row.cohort.toLowerCase().includes(q)
      );
    });
  }, [roster, searchQuery, cohortFilter, statusFilter]);

  const classAvgAttention = useMemo(() => {
    if (roster.length === 0) return 0;
    return Math.round(roster.reduce((sum, r) => sum + r.avgAttention, 0) / roster.length);
  }, [roster]);

  const totalAlerts = useMemo(
    () => roster.reduce((sum, r) => sum + r.pauseAlerts, 0),
    [roster],
  );

  const handleExportCsv = () => {
    const header = [
      'Student Name',
      'Wallet Address',
      'Cohort',
      'Lectures Completed',
      'Avg Attention (%)',
      'Pause Alerts',
      'ATTN Balance',
      'Status',
    ];
    const rows = filteredRoster.map((r) => [
      `"${r.studentName.replace(/"/g, '""')}"`,
      r.walletAddress,
      r.cohort,
      r.lecturesCompleted,
      r.avgAttention,
      r.pauseAlerts,
      r.attnBalance,
      r.proofStatus,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'verilisten-attention-metrics.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePublishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanSpeaker = speaker.trim();
    const cleanSummary = summary.trim();
    if (cleanTitle.length < 4 || cleanTitle.length > VALIDATION_LIMITS.TITLE_MAX) {
      setFormError(`Title must be between 4 and ${VALIDATION_LIMITS.TITLE_MAX} characters.`);
      return;
    }
    if (cleanSpeaker.length < 2 || cleanSpeaker.length > VALIDATION_LIMITS.NAME_MAX) {
      setFormError('Please provide the lecturer or host name.');
      return;
    }
    if (cleanSummary.length < 10 || cleanSummary.length > VALIDATION_LIMITS.SUMMARY_MAX) {
      setFormError('Please provide a brief 1–2 sentence module summary.');
      return;
    }

    onPublishLecture({
      courseCode: courseCode.trim() || 'CS-412',
      moduleNumber: lectures.length + 1,
      title: cleanTitle,
      speaker: cleanSpeaker,
      format,
      durationSec: Math.max(60, Math.min(3600, Number(durationSec) || 180)),
      rewardPoolAttn: Math.max(10, Math.min(500, Number(rewardPoolAttn) || 60)),
      minAttentionPercent: contractState.minAttentionThreshold,
      summary: cleanSummary,
      chapters: [
        { timeSec: 0, title: 'Opening Concepts' },
        { timeSec: Math.round(durationSec * 0.33), title: 'Core Protocol Design' },
        { timeSec: Math.round(durationSec * 0.66), title: 'Security Trade-offs & Q&A' },
      ],
      transcriptCue: [
        `${cleanTitle} begins with foundational assumptions and real-world campus deployment goals.`,
        `Presented by ${cleanSpeaker}, examining how cryptographic commitments keep student participation verifiable without surveillance.`,
        `Wrap up by generating a blinded Merkle root and anchoring your verified listening proof on-chain.`,
      ],
    });

    setTitle('');
    setSpeaker('');
    setSummary('');
    setFormError(null);
    setPublishOpen(false);
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E6EC] pb-6">
        <div>
          <p className="text-xs font-medium text-[#64748B]">
            Faculty Governance · CS-412 Blockchain Systems
          </p>
          <h1 className="mt-1.5 text-[clamp(1.75rem,3vw,2.25rem)] font-bold tracking-tight text-[#0F172A]">
            Teacher Attention Desk
          </h1>
          <p className="mt-1.5 text-sm text-[#475569] max-w-2xl">
            Monitor anonymized attention metrics across cohorts, tune smart-contract verification thresholds, and export verifiable participation records.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#0F172A] bg-white border border-[#E2E6EC] hover:bg-[#F8FAFC] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setPublishOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Publish Lecture
          </button>
        </div>
      </div>

      {/* KPI Strip — Full-Width Single Elevation */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Class average attention</p>
          <p className="mt-2 text-2xl font-bold text-[#0F172A] font-mono tabular-nums">
            {classAvgAttention}%
          </p>
          <p className="mt-1 text-xs text-[#047857]">Above {contractState.minAttentionThreshold}% target</p>
        </div>
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Verified on-chain proofs</p>
          <p className="mt-2 text-2xl font-bold text-[#0F172A] font-mono tabular-nums">
            {contractState.totalVerifiedProofs}
          </p>
          <p className="mt-1 text-xs text-[#64748B] tabular-nums">
            {contractState.totalRejectedProofs} rejected by contract
          </p>
        </div>
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">ATTN tokens minted</p>
          <p className="mt-2 text-2xl font-bold text-[#0F172A] font-mono tabular-nums">
            {contractState.totalMintedAttn}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            {contractState.tokensPerEpoch} ATTN base / epoch
          </p>
        </div>
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Auto-pause events</p>
          <p className="mt-2 text-2xl font-bold text-[#0F172A] font-mono tabular-nums">
            {totalAlerts}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">Zero raw video stored</p>
        </div>
      </div>

      {/* Attention Curve + Governance Threshold Control */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-8 bg-white border border-[#E2E6EC] rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Aggregate Attention Retention Curve
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                Cohort-level active focus percentage across lecture timeline (privacy-preserving averages)
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-[#475569] shrink-0">
              <span>Focused %</span>
              <span className="text-[#94A3B8]">Class Avg %</span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={INITIAL_ATTENTION_SERIES} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="focusFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#1D4ED8" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E6EC" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis domain={[50, 100]} tick={{ fill: '#64748B', fontSize: 12 }} axisLine={false} tickLine={false} unit="%" />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E6EC',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.06)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="focused"
                  name="Active Focus"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  fill="url(#focusFill)"
                />
                <Area
                  type="monotone"
                  dataKey="classAvg"
                  name="Course Baseline"
                  stroke="#64748B"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  fill="none"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-[#E2E6EC] rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">
                Contract Verification Policy
              </h2>
              <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                Adjust the minimum focus ratio enforced by <span className="font-mono text-[#0F172A]">ProofOfListening.sol</span> before minting ATTN rewards.
              </p>
            </div>

            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between text-sm">
                <label htmlFor="min-attention-slider" className="font-medium text-[#334155]">
                  Minimum attention threshold
                </label>
                <span className="font-mono font-semibold tabular-nums text-[#1D4ED8]">
                  {contractState.minAttentionThreshold}%
                </span>
              </div>
              <input
                id="min-attention-slider"
                type="range"
                min={50}
                max={95}
                step={5}
                value={contractState.minAttentionThreshold}
                onChange={(e) => onUpdateThreshold(Number(e.target.value))}
                className="w-full accent-[#1D4ED8] cursor-pointer"
              />
              <div className="flex justify-between text-[11px] font-mono text-[#64748B]">
                <span>50%</span>
                <span>75% default</span>
                <span>95%</span>
              </div>
            </div>
          </div>

          <div className="border-t border-[#F1F5F9] pt-4 space-y-2 text-xs text-[#475569]">
            <div className="flex justify-between">
              <span>Reward formula</span>
              <span className="font-mono text-[#0F172A]">5 ATTN × focus tier</span>
            </div>
            <div className="flex justify-between">
              <span>Bonus tier (≥ 92%)</span>
              <span className="font-mono text-[#047857]">1.2× multiplier</span>
            </div>
            <div className="flex justify-between">
              <span>Biometric retention</span>
              <span className="font-medium text-[#0F172A]">None (Edge-only)</span>
            </div>
          </div>
        </section>
      </div>

      {/* Student Roster Table */}
      <section className="bg-white border border-[#E2E6EC] rounded-xl overflow-hidden">
        <div className="p-5 sm:px-6 border-b border-[#E2E6EC] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Student Participation Ledger</h2>
            <p className="text-xs text-[#64748B] mt-0.5 tabular-nums">
              Showing {filteredRoster.length} of {roster.length} enrolled students
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="roster-search" className="sr-only">
                Search students or wallets
              </label>
              <input
                id="roster-search"
                type="search"
                placeholder="Search student or 0x..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-3 py-2 text-xs border border-[#E2E6EC] rounded-lg bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              />
            </div>

            <label htmlFor="cohort-filter" className="sr-only">
              Filter by cohort
            </label>
            <select
              id="cohort-filter"
              value={cohortFilter}
              onChange={(e) => setCohortFilter(e.target.value as typeof cohortFilter)}
              className="px-3 py-2 text-xs border border-[#E2E6EC] rounded-lg bg-white text-[#334155] cursor-pointer"
            >
              <option value="All">All Sections</option>
              <option value="Section A">Section A</option>
              <option value="Section B">Section B</option>
              <option value="Section C">Section C</option>
            </select>

            <label htmlFor="status-filter" className="sr-only">
              Filter by proof status
            </label>
            <select
              id="status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="px-3 py-2 text-xs border border-[#E2E6EC] rounded-lg bg-white text-[#334155] cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="Verified">Verified</option>
              <option value="Partial">Partial</option>
              <option value="Attention Risk">Attention Risk</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E2E6EC] text-[11px] font-medium text-[#64748B]">
                <th className="py-3 px-6">Student</th>
                <th className="py-3 px-4">Wallet</th>
                <th className="py-3 px-4">Cohort</th>
                <th className="py-3 px-4 text-right">Modules</th>
                <th className="py-3 px-4 text-right">Avg Focus</th>
                <th className="py-3 px-4 text-right">Alerts</th>
                <th className="py-3 px-4 text-right">ATTN</th>
                <th className="py-3 px-6 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-sm">
              {filteredRoster.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-[#64748B]">
                    No students match your current search or filter criteria.
                  </td>
                </tr>
              ) : (
                filteredRoster.map((row) => (
                  <tr key={row.studentId} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-3 px-6 font-medium text-[#0F172A] whitespace-nowrap">
                      {row.studentName}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#64748B] whitespace-nowrap">
                      {shortenHash(row.walletAddress, 6, 4)}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#475569] whitespace-nowrap">
                      {row.cohort}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#0F172A]">
                      {row.lecturesCompleted}/{lectures.length}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#0F172A]">
                      {row.avgAttention}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-[#475569]">
                      {row.pauseAlerts}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-medium text-[#0F172A]">
                      {row.attnBalance}
                    </td>
                    <td
                      className={`py-3 px-6 text-right text-xs font-medium whitespace-nowrap ${
                        row.proofStatus === 'Verified'
                          ? 'text-[#047857]'
                          : row.proofStatus === 'Partial'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                      }`}
                    >
                      {row.proofStatus}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Publish Lecture Modal */}
      {publishOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="publish-lecture-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
        >
          <div className="w-full max-w-lg bg-white border border-[#E2E6EC] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E2E6EC] flex items-center justify-between">
              <h2 id="publish-lecture-title" className="text-base font-semibold text-[#0F172A]">
                Publish Course Lecture or Podcast
              </h2>
              <button
                type="button"
                aria-label="Close publish lecture dialog"
                onClick={() => setPublishOpen(false)}
                className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePublishSubmit} className="p-6 space-y-4">
              {formError && (
                <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                  {formError}
                </p>
              )}

              <div>
                <label htmlFor="lec-title" className="block text-xs font-medium text-[#334155] mb-1">
                  Title
                </label>
                <input
                  id="lec-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Layer-2 Rollups and Data Availability"
                  className="w-full px-3 py-2 text-sm border border-[#E2E6EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="lec-speaker" className="block text-xs font-medium text-[#334155] mb-1">
                    Instructor / Host
                  </label>
                  <input
                    id="lec-speaker"
                    type="text"
                    required
                    value={speaker}
                    onChange={(e) => setSpeaker(e.target.value)}
                    placeholder="Dr. Kamran Ali"
                    className="w-full px-3 py-2 text-sm border border-[#E2E6EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label htmlFor="lec-course" className="block text-xs font-medium text-[#334155] mb-1">
                    Course Code
                  </label>
                  <input
                    id="lec-course"
                    type="text"
                    value={courseCode}
                    onChange={(e) => setCourseCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-[#E2E6EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label htmlFor="lec-format" className="block text-xs font-medium text-[#334155] mb-1">
                    Format
                  </label>
                  <select
                    id="lec-format"
                    value={format}
                    onChange={(e) => setFormat(e.target.value as 'Lecture' | 'Podcast')}
                    className="w-full px-3 py-2 text-sm border border-[#E2E6EC] rounded-lg bg-white"
                  >
                    <option value="Lecture">Lecture</option>
                    <option value="Podcast">Podcast</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="lec-duration" className="block text-xs font-medium text-[#334155] mb-1">
                    Duration (s)
                  </label>
                  <input
                    id="lec-duration"
                    type="number"
                    min={60}
                    max={3600}
                    value={durationSec}
                    onChange={(e) => setDurationSec(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-[#E2E6EC] rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="lec-reward" className="block text-xs font-medium text-[#334155] mb-1">
                    ATTN Pool
                  </label>
                  <input
                    id="lec-reward"
                    type="number"
                    min={10}
                    max={500}
                    value={rewardPoolAttn}
                    onChange={(e) => setRewardPoolAttn(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-[#E2E6EC] rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="lec-summary" className="block text-xs font-medium text-[#334155] mb-1">
                  Summary
                </label>
                <textarea
                  id="lec-summary"
                  required
                  rows={3}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Describe the core blockchain learning objectives verified by this session."
                  className="w-full px-3 py-2 text-sm border border-[#E2E6EC] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setPublishOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-[#475569] border border-[#E2E6EC] rounded-lg hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg cursor-pointer"
                >
                  Publish Module
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
