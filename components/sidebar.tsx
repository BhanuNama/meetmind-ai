'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion } from 'framer-motion'
import { Brain, Search, Briefcase, CheckSquare, GitBranch, Sparkles } from 'lucide-react'
import { UserButton } from '@clerk/nextjs'
import { ThemeToggle } from '@/components/theme-toggle'

const NAV_ITEMS = [
  { name: 'Overview', href: '/dashboard', icon: Brain, exact: true },
  { name: 'Meetings', href: '/dashboard/meetings', icon: Briefcase },
  { name: 'Decision Ledger', href: '/dashboard/decisions', icon: GitBranch },
  { name: 'Action Items', href: '/dashboard/action-items', icon: CheckSquare },
  { name: 'Hybrid Search', href: '/dashboard/search', icon: Search },
]

export function Sidebar() {
  const pathname = usePathname()

  return (
    <aside
      className="hidden lg:flex flex-col w-[260px] shrink-0 h-full overflow-y-auto z-20 border-r"
      style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
    >
      {/* Brand Header */}
      <div className="px-6 pt-6 pb-5 flex items-center justify-between">
        <Link href="/dashboard" className="flex items-center gap-3 group">
          <div
            className="h-9 w-9 rounded-xl flex items-center justify-center shadow-xs transition-transform duration-200 group-hover:scale-105"
            style={{ background: 'var(--accent-2)', color: 'var(--surface)' }}
          >
            <Brain className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-[15.5px] tracking-tight" style={{ color: 'var(--text-1)' }}>
                MeetMind
              </span>
              <span
                className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded-md border"
                style={{ background: 'var(--accent-light)', color: 'var(--accent-text)', borderColor: 'var(--accent-border)' }}
              >
                AI
              </span>
            </div>
            <p className="text-[11px] font-medium" style={{ color: 'var(--text-3)' }}>
              Decision Memory
            </p>
          </div>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="px-3.5 space-y-1 flex-1">
        <p
          className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.14em]"
          style={{ color: 'var(--text-3)' }}
        >
          Workspace
        </p>

        {NAV_ITEMS.map((item) => {
          const isActive = item.exact ? pathname === item.href : pathname.startsWith(item.href)
          const Icon = item.icon

          return (
            <Link
              key={item.name}
              href={item.href}
              className="relative flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] font-semibold transition-colors"
              style={{
                color: isActive ? 'var(--text-1)' : 'var(--text-2)',
              }}
            >
              {isActive && (
                <motion.div
                  layoutId="sidebar-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-xl border"
                  style={{
                    background: 'var(--surface-2)',
                    borderColor: 'var(--border-2)',
                    boxShadow: 'var(--shadow-sm)',
                  }}
                />
              )}
              <Icon
                className="h-[17px] w-[17px] relative z-10 transition-colors"
                style={{ color: isActive ? 'var(--accent)' : 'var(--text-3)' }}
              />
              <span className="relative z-10">{item.name}</span>
            </Link>
          )
        })}
      </nav>

      {/* Engine Status */}
      <div className="px-4 pb-4">
        <div
          className="p-3.5 rounded-xl border space-y-1"
          style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11.5px] font-bold" style={{ color: 'var(--text-1)' }}>
              Hybrid RRF + Drift Engine
            </span>
          </div>
          <p className="text-[11px] leading-snug flex items-center gap-1" style={{ color: 'var(--text-3)' }}>
            <Sparkles className="h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
            Local 384-dim + BM25 active
          </p>
        </div>
      </div>

      {/* Footer */}
      <div
        className="px-4 py-4 border-t flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <UserButton appearance={{ elements: { avatarBox: 'h-8 w-8 shadow-xs' } }} />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-1)' }}>
              Account
            </p>
            <p className="text-[11px] truncate" style={{ color: 'var(--text-3)' }}>
              Manage profile
            </p>
          </div>
        </div>
        <ThemeToggle />
      </div>
    </aside>
  )
}
