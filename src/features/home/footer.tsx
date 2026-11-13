"use client"

const footerLinks = [
  { label: "How It Works", href: "/#how-it-works" },
  { label: "FAQ", href: "/#faq" },
  { label: "Contact", href: "/#contact" },
  { label: "Blog", href: "/blog" }
]

export function Footer() {
  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!href.startsWith("/#")) return
    const element = document.querySelector(href.slice(1))
    if (element) {
      e.preventDefault()
      element.scrollIntoView({ behavior: "smooth" })
    }
  }

  return (
    <footer className="bg-navy py-8 px-8">
      <div className="max-w-[1100px] mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
        {/* Logo */}
        <a href="/" className="flex items-center gap-2">
          <div className="w-8 h-8 bg-amber rounded-lg flex items-center justify-center">
            <span className="font-[var(--font-clash)] text-navy font-bold text-lg">B</span>
          </div>
          <span className="font-[var(--font-clash)] text-base tracking-tight">
            <span className="text-white">BuyBack</span>
            <span className="text-amber">Program</span>
          </span>
        </a>

        {/* Copyright */}
        <p className="text-white/40 text-sm text-center">
          {"© 2025 BuyBackProgram.ca. Toronto's trusted device buyback service."}
        </p>

        {/* Links */}
        <div className="flex items-center gap-6">
          {footerLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => handleNavClick(e, link.href)}
              className="text-white/40 hover:text-amber transition-colors text-sm"
            >
              {link.label}
            </a>
          ))}
        </div>
      </div>
    </footer>
  )
}
