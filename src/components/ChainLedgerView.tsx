import { useState } from 'react';
import { CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';
import { ContractState } from '../types/lms';
import { validateChainIntegrity } from '../utils/ledger';
import { shortenHash } from '../utils/proofCrypto';

interface ChainLedgerViewProps {
  contractState: ContractState;
}

export function ChainLedgerView({ contractState }: ChainLedgerViewProps) {
  const [integrityReport, setIntegrityReport] = useState<{
    valid: boolean;
    checkedBlocks: number;
    brokenAtBlock?: number;
  } | null>(null);
  const [checking, setChecking] = useState(false);

  const handleAuditChain = async () => {
    setChecking(true);
    const result = await validateChainIntegrity(contractState.blocks);
    setIntegrityReport(result);
    setChecking(false);
  };

  const blocksDescending = [...contractState.blocks].reverse();

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E2E6EC] pb-6">
        <div>
          <p className="text-xs font-medium text-[#64748B]">
            Decentralized Proof Ledger · Local EVM Chain ID {contractState.chainId}
          </p>
          <h1 className="mt-1.5 text-[clamp(1.75rem,3vw,2.25rem)] font-bold tracking-tight text-[#0F172A]">
            Chain Ledger & Receipts
          </h1>
          <p className="mt-1.5 text-sm text-[#475569] max-w-2xl">
            Every submitted listening proof is hashed into an immutable block referencing its predecessor. Raw biometric data is never written to the ledger.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAuditChain}
          disabled={checking}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4" />
          {checking ? 'Auditing Hashes...' : 'Verify Chain Integrity'}
        </button>
      </div>

      {integrityReport && (
        <div
          className={`rounded-xl px-4 py-3.5 border flex items-center gap-2.5 text-sm ${
            integrityReport.valid
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
          }`}
        >
          {integrityReport.valid ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <ShieldAlert className="w-5 h-5 shrink-0" />
          )}
          <span>
            {integrityReport.valid
              ? `Chain verified: all ${integrityReport.checkedBlocks} blocks match their previous SHA-256 hash links.`
              : `Integrity break detected at Block #${integrityReport.brokenAtBlock}.`}
          </span>
        </div>
      )}

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Latest block</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
            #{contractState.blocks.length - 1}
          </p>
        </div>
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Spent nullifiers</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
            {contractState.usedNullifiers.length}
          </p>
        </div>
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">Verifier contract</p>
          <p className="mt-2 text-sm font-mono text-[#0F172A]">
            {shortenHash(contractState.contractAddress, 8, 6)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E6EC] rounded-xl p-5">
          <p className="text-xs text-[#64748B]">ATTN token supply</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#047857]">
            {contractState.totalMintedAttn}
          </p>
        </div>
      </div>

      {/* Block Feed */}
      <section className="space-y-4">
        {blocksDescending.map((block) => (
          <article
            key={block.blockNumber}
            className="bg-white border border-[#E2E6EC] rounded-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-[#E2E6EC] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-[#0F172A] font-mono tabular-nums">
                  Block #{block.blockNumber}
                </span>
                <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                <span className="text-[#64748B]">
                  {new Date(block.timestampMs).toLocaleString()}
                </span>
                <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                <span className="font-mono text-[#475569] tabular-nums">
                  Gas {block.gasUsed.toLocaleString()}
                </span>
              </div>
              <div className="font-mono text-[11px] text-[#64748B]">
                Hash {shortenHash(block.blockHash, 10, 8)}
              </div>
            </div>

            <div className="p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-[#64748B]">Previous hash: </span>
                  <span className="font-mono text-[#334155] break-all">
                    {shortenHash(block.prevHash, 14, 10)}
                  </span>
                </div>
                <div>
                  <span className="text-[#64748B]">Validator: </span>
                  <span className="font-mono text-[#334155]">{block.validator}</span>
                </div>
              </div>

              {block.transactions.length === 0 ? (
                <p className="text-xs text-[#64748B] pt-2 border-t border-[#F1F5F9]">
                  Genesis block initialized VeriListen ProofOfListening and ATTN token registry.
                </p>
              ) : (
                <div className="border-t border-[#F1F5F9] pt-3 space-y-2.5">
                  {block.transactions.map((tx) => (
                    <div
                      key={tx.txHash}
                      className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-[#0F172A]">{tx.studentName}</span>
                          <span aria-hidden="true" className="text-[#CBD5E1]">·</span>
                          <span className="text-[#475569]">{tx.lectureTitle}</span>
                        </div>
                        <div className="font-mono text-[11px] text-[#64748B] flex flex-wrap gap-x-3 gap-y-1">
                          <span>Tx {shortenHash(tx.txHash, 8, 6)}</span>
                          <span>Merkle {shortenHash(tx.merkleRoot, 8, 6)}</span>
                          <span>Focus {tx.attentionRatio}%</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 shrink-0">
                        <span
                          className={`font-medium ${
                            tx.status === 'confirmed' ? 'text-[#047857]' : 'text-[#B91C1C]'
                          }`}
                        >
                          {tx.status === 'confirmed'
                            ? `Confirmed (+${tx.tokensMinted} ATTN)`
                            : `Reverted — ${tx.note}`}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
