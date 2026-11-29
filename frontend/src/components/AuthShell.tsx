import type { ReactNode } from 'react'

export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen flex">
      <aside className="hidden md:flex w-1/2 bg-sand flex-col px-20 py-28">
        <span className="text-5xl font-bold">FindIt</span>
        <p className="text-3xl font-medium mt-auto max-w-[520px]">Lost something on campus? Let's find it.</p>
        <p className="text-lg text-muted mt-6 mb-auto max-w-[480px]">
          Report lost items, browse found ones and get your belongings back safely.
        </p>
      </aside>
      <main className="flex-1 flex items-center justify-center px-8">
        <div className="w-full max-w-[400px]">{children}</div>
      </main>
    </div>
  )
}