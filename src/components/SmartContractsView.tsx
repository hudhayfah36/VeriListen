import React, { useState } from 'react';
import { Check, Copy, ShieldCheck } from 'lucide-react';
import { SOLIDITY_PROOF_CONTRACT, SOLIDITY_TOKEN_CONTRACT } from '../data/seedData';
import { ContractState } from '../types/lms';
import { computeNullifier, sha256Hex, signProofPayload } from '../utils/proofCrypto';

interface SmartContractsViewProps {
  contractState: ContractState;
}

export function SmartContractsView({ contractState }: SmartContractsViewProps) {
  const [selectedSource, setSelectedSource] = useState<'verifier' | 'token'>('verifier');
  const [copied, setCopied] = useState(false);

  // Interactive Proof Verifier Sandbox
  const [verifyWallet, setVerifyWallet] = useState('0x7a2f8c1d4e9b6032a11c8e5d0f9b4a7c2e1d8034');
  const [verifyLectureId, setVerifyLectureId] = useState('lec-consensus-01');
  const [verifyAttention, setVerifyAttention] = useState(88);
  const [verifyEpochs, setVerifyEpochs] = useState(4);
  const [verifyRootSeed, setVerifyRootSeed] = useState('demo-merkle-leaves-batch-09');
  const [verifyResult, setVerifyResult] = useState<{
    eligible: boolean;
    reason: string;
    merkleRoot: string;
    nullifier: string;
    signature: string;
  } | null>(null);

  const sourceCode =
    selectedSource === 'verifier' ? SOLIDITY_PROOF_CONTRACT : SOLIDITY_TOKEN_CONTRACT;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(sourceCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API fallback ignored
    }
  };

  const handleRunVerifier = async (e: React.FormEvent) => {
    e.preventDefault();
    const merkleRoot = await sha256Hex(verifyRootSeed.trim() || 'empty');
    const nullifier = await computeNullifier(verifyWallet.trim(), verifyLectureId.trim(), merkleRoot);
    const signature = await signProofPayload({
      studentWallet: verifyWallet.trim(),
      lectureId: verifyLectureId.trim(),
      merkleRoot,
      attentionRatio: verifyAttention,
      epochCount: verifyEpochs,
    });

    if (contractState.usedNullifiers.includes(nullifier)) {
      setVerifyResult({
        eligible: false,
        reason: 'Reverted: ReplayDetected — this nullifier was already redeemed on-chain.',
        merkleRoot,
        nullifier,
        signature,
      });
      return;
    }

    if (verifyAttention < contractState.minAttentionThreshold) {
      setVerifyResult({
        eligible: false,
        reason: `Reverted: InsufficientAttention — ${verifyAttention}% is below contract requirement (${contractState.minAttentionThreshold}%).`,
        merkleRoot,
        nullifier,
        signature,
      });
      return;
    }

    const passingEpochs = Math.max(1, Math.round((verifyEpochs * verifyAttention) / 100));
    const mult = verifyAttention >= 92 ? 1.2 : verifyAttention >= 85 ? 1.1 : 1.0;
    const reward = Math.round(passingEpochs * contractState.tokensPerEpoch * mult);

    setVerifyResult({
      eligible: true,
      reason: `Proof valid — ProofOfListening.sol would mint ${reward} ${contractState.tokenSymbol} to this wallet.`,
      merkleRoot,
      nullifier,
      signature,
    });
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[#E2E6EC] pb-6">
        <p className="text-xs font-medium text-[#64748B]">
          Solidity ^0.8.20 · EVM-Compatible Architecture
        </p>
        <h1 className="mt-1.5 text-[clamp(1.75rem,3vw,2.25rem)] font-bold tracking-tight text-[#0F172A]">
          Smart Contracts & Proof Verifier
        </h1>
        <p className="mt-1.5 text-sm text-[#475569] max-w-2xl">
          Inspect the transparent Solidity contracts verifying attendance proofs and minting ATTN tokens without exposing student biometrics.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Source Viewer */}
        <section className="lg:col-span-7 bg-white border border-[#E2E6EC] rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E6EC] flex flex-wrap items-center justify-between gap-2 bg-[#F8FAFC]">
            <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-lg">
              <button
                type="button"
                onClick={() => setSelectedSource('verifier')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedSource === 'verifier'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                ProofOfListening.sol
              </button>
              <button
                type="button"
                onClick={() => setSelectedSource('token')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  selectedSource === 'token'
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                AttentionToken.sol
              </button>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#334155] bg-white border border-[#E2E6EC] rounded-lg hover:bg-[#F8FAFC] cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy Source'}
            </button>
          </div>
          <pre className="p-4 sm:p-5 text-[12px] leading-relaxed font-mono [font-variant-ligatures:none] bg-[#0F172A] text-slate-100 overflow-x-auto max-h-[560px]">
            <code>{sourceCode}</code>
          </pre>
        </section>

        {/* Interactive Verifier */}
        <section className="lg:col-span-5 bg-white border border-[#E2E6EC] rounded-xl p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Interactive Proof Dry-Run</h2>
            <p className="text-xs text-[#64748B] mt-1">
              Test how <span className="font-mono text-[#0F172A]">submitListeningProof()</span> evaluates attention scores, Merkle roots, and nullifiers.
            </p>
          </div>

          <form onSubmit={handleRunVerifier} className="space-y-4">
            <div>
              <label htmlFor="v-wallet" className="block text-xs font-medium text-[#334155] mb-1">
                Student wallet address
              </label>
              <input
                id="v-wallet"
                type="text"
                value={verifyWallet}
                onChange={(e) => setVerifyWallet(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-[#E2E6EC] rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="v-lecture" className="block text-xs font-medium text-[#334155] mb-1">
                  Lecture ID
                </label>
                <input
                  id="v-lecture"
                  type="text"
                  value={verifyLectureId}
                  onChange={(e) => setVerifyLectureId(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-[#E2E6EC] rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="v-epochs" className="block text-xs font-medium text-[#334155] mb-1">
                  Completed epochs
                </label>
                <input
                  id="v-epochs"
                  type="number"
                  min={1}
                  max={100}
                  value={verifyEpochs}
                  onChange={(e) => setVerifyEpochs(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-[#E2E6EC] rounded-lg"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="v-attention" className="font-medium text-[#334155]">
                  Submitted attention ratio
                </label>
                <span className="font-mono font-semibold tabular-nums text-[#0F172A]">
                  {verifyAttention}%
                </span>
              </div>
              <input
                id="v-attention"
                type="range"
                min={30}
                max={100}
                value={verifyAttention}
                onChange={(e) => setVerifyAttention(Number(e.target.value))}
                className="w-full accent-[#1D4ED8] cursor-pointer"
              />
              <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
                Current contract threshold: {contractState.minAttentionThreshold}%
              </p>
            </div>

            <div>
              <label htmlFor="v-seed" className="block text-xs font-medium text-[#334155] mb-1">
                Blinded leaf bundle input
              </label>
              <input
                id="v-seed"
                type="text"
                value={verifyRootSeed}
                onChange={(e) => setVerifyRootSeed(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono border border-[#E2E6EC] rounded-lg"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded-lg transition-colors cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4" />
              Verify Proof Against Contract
            </button>
          </form>

          {verifyResult && (
            <div
              className={`rounded-lg p-4 border space-y-2.5 text-xs ${
                verifyResult.eligible
                  ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
                  : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              }`}
            >
              <p className="font-semibold">{verifyResult.reason}</p>
              <div className="font-mono text-[11px] break-all space-y-1 opacity-90 pt-1 border-t border-current/15">
                <div><strong>Merkle Root:</strong> 0x{verifyResult.merkleRoot}</div>
                <div><strong>Nullifier:</strong> 0x{verifyResult.nullifier}</div>
                <div><strong>Signature:</strong> 0x{verifyResult.signature}</div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
