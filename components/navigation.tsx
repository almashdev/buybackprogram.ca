"use client"

import { useState, useEffect } from "react"
import { Menu, X } from "lucide-react"

const navLinks = [
  { label: "How It Works", href: "#how-it-works" },
  { label: "Get Estimate", href: "#estimator" },
  { label: "Business Sales", href: "#business-sales" },
  { label: "FAQ", href: "#faq" },
  { label: "Contact", href: "#contact" },
]

export function Navigation() {
  const [isOpen, setIsOpen] = useState(false)
  const [isScrolled, setIsScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10)
    }
    window.addEventListener("scroll", handleScroll)
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault()
    const element = document.querySelector(href)
    if (element) {
      element.scrollIntoView({ behavior: "smooth" })
    }
    setIsOpen(false)
  }

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 h-[68px] transition-all duration-300 ${
        isScrolled ? "bg-navy/[0.97] backdrop-blur-[12px]" : "bg-navy/[0.97] backdrop-blur-[12px]"
      }`}
      style={{ borderBottom: "1px solid rgba(245,158,11,0.15)" }}
    >
      <div className="max-w-[1200px] mx-auto px-4 h-full flex items-center justify-between">
        {/* Logo */}
        <a href="#home" onClick={(e) => handleNavClick(e, "#home")} className="flex items-center gap-2">
          <div className="w-9 h-9 bg-amber rounded-lg flex items-center justify-center">
            <span className="font-[var(--font-clash)] text-navy font-bold text-xl">B</span>
          </div>
          <span className="font-[var(--font-clash)] text-lg tracking-tight">
            <span className="text-white">BuyBack</span>
            <span className="text-amber">Program</span>
          </span>
        </a>

        {/* Desktop Navigation */}
        <div className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => handleNavClick(e, link.href)}
              className="text-white/70 hover:text-amber transition-colors text-[0.875rem] font-sans"
            >
              {link.label}
            </a>
          ))}
          <a
            href="#get-offer"
            onClick={(e) => handleNavClick(e, "#get-offer")}
            className="bg-amber text-navy font-semibold px-5 py-2 rounded-md hover:bg-amber-light transition-colors text-sm"
          >
            Get an Offer
          </a>
        </div>

        {/* Mobile Menu Button */}
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="md:hidden text-white p-2"
          aria-label="Toggle menu"
        >
          {isOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Menu */}
      {isOpen && (
        <div className="md:hidden bg-navy border-t border-amber/15">
          <div className="px-4 py-4 flex flex-col gap-4">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className="text-white/70 hover:text-amber transition-colors text-[0.875rem] font-sans py-2"
              >
                {link.label}
              </a>
            ))}
            <a
              href="#get-offer"
              onClick={(e) => handleNavClick(e, "#get-offer")}
              className="bg-amber text-navy font-semibold px-5 py-2.5 rounded-md hover:bg-amber-light transition-colors text-sm text-center"
            >
              Get an Offer
            </a>
          </div>
        </div>
      )}
    </nav>
  )
}
