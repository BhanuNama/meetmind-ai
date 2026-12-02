import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import { Sidebar } from '@/components/sidebar'
import { MobileHeader } from '@/components/mobile-header'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { userId } = await auth()
  if (!userId) redirect('/sign-in')

  return (
    <div
      className="h-screen w-full flex overflow-hidden font-sans relative"
      style={{ background: 'var(--bg)', color: 'var(--text-1)' }}
    >
      <Sidebar />

      <div className="flex-1 h-full overflow-y-auto w-full relative flex flex-col">
        <MobileHeader />
        <main className="flex-1 overflow-y-auto relative">
          <div className="max-w-[1320px] mx-auto w-full h-full">
            {children}
          </div>
        </main>
      </div>
    </div>
  )
}
