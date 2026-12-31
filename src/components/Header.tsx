import { NavTab } from '../types/lms';
import { Menu, X } from 'lucide-react';
import { useState } from 'react';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  userEmail: string | null;
  onAuthClick: () => void;
  authBusy: boolean;
}

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'lectures', label: 'Lectures' },
  { id: 'teacher', label: 'Teacher Desk' },
  { id: 'ledger', label: 'Chain Ledger' },
  { id: 'contracts', label: 'Contracts' },
];

export function Header({
  activeTab,
  onSelectTab,
  userEmail,
  onAuthClick,
  authBusy,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNav = (id: NavTab) => {
    onSelectTab(id);
    setMobileMenuOpen(false);
  };

  const accountLabel = userEmail
    ? userEmail.split('@')[0].slice(0, 14)
    : authBusy
      ? 'Connecting...'
      : 'Sign In';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#E2E6EC]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => handleNav('lectures')}
          className="text-lg font-bold tracking-tight text-[#0F172A] font-[var(--font-display)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          VeriListen
        </button>

        {/* Zone 2: 4 clean single-line text nav links */}
        <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-[#1D4ED8]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#1D4ED8]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onAuthClick}
            disabled={authBusy}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {userEmail ? `Sign Out (${accountLabel})` : accountLabel}
          </button>

          <button
            type="button"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E2E6EC] text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#E2E6EC] bg-white px-4 py-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNav(item.id)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                    : 'text-[#334155] hover:bg-[#F8FAFC]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              onAuthClick();
            }}
            disabled={authBusy}
            className="w-full mt-2 px-3 py-2.5 rounded-lg text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] cursor-pointer"
          >
            {userEmail ? `Sign Out (${accountLabel})` : accountLabel}
          </button>
        </div>
      )}
    </header>
  );
}
