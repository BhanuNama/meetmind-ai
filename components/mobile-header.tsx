'use client'

import { useState, useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { Brain, Menu, X, Plus, ArrowLeft, Briefcase, CheckSquare, Search, GitBranch } from 'lucide-react'
import { UserButton } from '@clerk/nextjs'
import { UploadMeetingModal } from '@/components/upload-meeting-modal'
import { ThemeToggle } from '@/components/theme-toggle'

const NAV_ITEMS = [
  { name: 'Overview', href: '/dashboard', icon: Brain, exact: true },
  { name: 'Meetings', href: '/dashboard/meetings', icon: Briefcase },
  { name: 'Decision Ledger', href: '/dashboard/decisions', icon: GitBranch },
  { name: 'Action Items', href: '/dashboard/action-items', icon: CheckSquare },
  { name: 'Hybrid Search', href: '/dashboard/search', icon: Search },
]

export function MobileHeader() {
  const [isOpen, setIsOpen] = useState(false)
  const [uploadOpen, setUploadOpen] = useState(false)
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    setIsOpen(false)
  }, [pathname])

  const isMeetingDetail =
    pathname.startsWith('/dashboard/meetings/') && pathname !== '/dashboard/meetings'

  return (
    <>
      <header
        className="lg:hidden sticky top-0 z-40 w-full glass-panel border-b px-4 py-3 flex items-center justify-between"
        style={{ borderColor: 'var(--border)' }}
      >
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsOpen(true)}
            className="h-9 w-9 rounded-xl flex items-center justify-center border active:scale-95 transition-transform"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-1)' }}
            aria-label="Open menu"
          >
            <Menu className="h-[18px] w-[18px]" />
          </button>

          {isMeetingDetail && (
            <button
              onClick={() => router.back()}
              className="h-9 w-9 rounded-xl flex items-center justify-center border active:scale-95 transition-transform"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
              aria-label="Go back"
            >
              <ArrowLeft className="h-[18px] w-[18px]" />
            </button>
          )}

          <Link href="/dashboard" className="flex items-center gap-2 ml-1">
            <div
              className="h-7 w-7 rounded-lg flex items-center justify-center shadow-xs"
              style={{ background: 'var(--accent-2)', color: 'var(--surface)' }}
            >
              <Brain className="h-4 w-4" />
            </div>
            <span className="font-bold text-[15px] tracking-tight hidden sm:block" style={{ color: 'var(--text-1)' }}>
              MeetMind
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-2.5">
          <ThemeToggle />
          <button
            onClick={() => setUploadOpen(true)}
            className="btn-primary flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-[13px] font-bold"
          >
            <Plus className="h-4 w-4" /> Capture
          </button>
          <UserButton appearance={{ elements: { avatarBox: 'h-8 w-8 shadow-xs' } }} />
        </div>
      </header>

      <AnimatePresence>
        {isOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-slate-950/35 backdrop-blur-xs z-[60] lg:hidden"
            />

            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="fixed top-0 left-0 bottom-0 w-[280px] z-[70] shadow-2xl flex flex-col lg:hidden border-r"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div
                className="p-5 flex items-center justify-between border-b"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="h-8 w-8 rounded-xl flex items-center justify-center"
                    style={{ background: 'var(--accent-2)', color: 'var(--surface)' }}
                  >
                    <Brain className="h-4 w-4" />
                  </div>
                  <span className="font-bold text-[16px] tracking-tight" style={{ color: 'var(--text-1)' }}>
                    MeetMind AI
                  </span>
                </div>
                <button
                  onClick={() => setIsOpen(false)}
                  className="h-8 w-8 rounded-xl border flex items-center justify-center"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-3.5 space-y-1 flex-1 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const isActive = item.exact ? pathname === item.href : pathname.startsWith(item.href)
                  const Icon = item.icon
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      className="flex items-center gap-3 px-4 py-3 rounded-xl text-[14px] font-semibold transition-colors border"
                      style={{
                        background: isActive ? 'var(--surface-2)' : 'transparent',
                        borderColor: isActive ? 'var(--border-2)' : 'transparent',
                        color: isActive ? 'var(--text-1)' : 'var(--text-2)',
                      }}
                    >
                      <Icon
                        className="h-[18px] w-[18px]"
                        style={{ color: isActive ? 'var(--accent)' : 'var(--text-3)' }}
                      />
                      {item.name}
                    </Link>
                  )
                })}
              </div>

              <div
                className="p-4 border-t flex items-center gap-3"
                style={{ borderColor: 'var(--border)', background: 'var(--surface-2)' }}
              >
                <UserButton appearance={{ elements: { avatarBox: 'h-9 w-9 shadow-xs' } }} />
                <div>
                  <p className="text-[14px] font-bold leading-none" style={{ color: 'var(--text-1)' }}>
                    Account
                  </p>
                  <p className="text-[12px] mt-1" style={{ color: 'var(--text-3)' }}>
                    Manage profile
                  </p>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <UploadMeetingModal
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onMeetingCreated={() => {
          window.location.reload()
        }}
      />
    </>
  )
}
