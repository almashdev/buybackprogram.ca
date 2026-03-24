import Link from "next/link"

export function BlogNav() {
  return (
    <nav
      className="fixed top-0 left-0 right-0 z-50 h-[68px] bg-navy/[0.97] backdrop-blur-[12px]"
      style={{ borderBottom: "1px solid rgba(245,158,11,0.15)" }}
    >
      <div className="max-w-[1200px] mx-auto px-4 h-full flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <div className="w-9 h-9 bg-amber rounded-lg flex items-center justify-center">
            <span className="font-[var(--font-clash)] text-navy font-bold text-xl">B</span>
          </div>
          <span className="font-[var(--font-clash)] text-lg tracking-tight">
            <span className="text-white">BuyBack</span>
            <span className="text-amber">Program</span>
          </span>
        </Link>

        <div className="flex items-center gap-6">
          <Link href="/blog" className="text-white/70 hover:text-amber transition-colors text-sm font-sans">
            Blog
          </Link>
          <Link
            href="/#get-offer"
            className="bg-amber text-navy font-semibold px-5 py-2 rounded-md hover:bg-amber-light transition-colors text-sm"
          >
            Get an Offer
          </Link>
        </div>
      </div>
    </nav>
  )
}
