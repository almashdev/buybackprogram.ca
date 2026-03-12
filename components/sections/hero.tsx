"use client"

import { Smartphone, Laptop, Tablet } from "lucide-react"

export function HeroSection() {
  const handleScroll = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault()
    const element = document.querySelector(href)
    if (element) {
      element.scrollIntoView({ behavior: "smooth" })
    }
  }

  return (
    <section
      id="home"
      className="min-h-screen bg-navy relative overflow-hidden pt-[68px]"
    >
      {/* Grid texture */}
      <div className="absolute inset-0 grid-texture" />
      
      {/* Amber glow effects */}
      <div className="absolute inset-0 amber-glow-tr" />
      <div className="absolute inset-0 amber-glow-bl" />

      <div className="relative max-w-[1100px] mx-auto px-8 py-20 min-h-[calc(100vh-68px)] flex items-center">
        <div className="grid lg:grid-cols-2 gap-12 lg:gap-16 items-center w-full">
          {/* Left Column - Content */}
          <div className="flex flex-col gap-8">
            {/* Badge */}
            <div className="inline-flex items-center gap-2 border border-amber rounded-full px-4 py-1.5 w-fit">
              <span className="w-2 h-2 bg-amber rounded-full animate-pulse-dot" />
              <span className="text-amber text-sm font-sans">Toronto & GTA — Same Day Payment</span>
            </div>

            {/* Heading */}
            <h1 className="font-[var(--font-clash)] text-white text-[clamp(2.5rem,5vw,3.8rem)] leading-[1.1] tracking-[-0.02em]">
              Sell Your Phone.
              <br />
              <span className="text-amber">Get Paid Today.</span>
            </h1>

            {/* Subtext */}
            <p className="text-white/65 text-lg max-w-[460px] leading-relaxed font-sans">
              Fast, fair offers on used iPhones, Androids, iPads, and MacBooks. Drop off locally or ship. Cash in hand same day — no listings, no waiting.
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-wrap gap-4">
              <a
                href="#estimator"
                onClick={(e) => handleScroll(e, "#estimator")}
                className="inline-flex items-center gap-2 bg-amber text-navy font-semibold px-6 py-3 rounded-lg hover:bg-amber-light transition-colors"
              >
                <span>📱</span>
                Get an Estimate
              </a>
              <a
                href="#business-sales"
                onClick={(e) => handleScroll(e, "#business-sales")}
                className="inline-flex items-center gap-2 border border-white text-white font-semibold px-6 py-3 rounded-lg hover:bg-white/10 transition-colors"
              >
                <span>🏢</span>
                Selling for a Business?
              </a>
            </div>

            {/* Stats */}
            <div className="pt-6 border-t border-white/10 mt-4">
              <div className="flex flex-wrap gap-8">
                <div>
                  <p className="font-[var(--font-clash)] text-amber text-2xl font-semibold">10,000+</p>
                  <p className="text-white/50 text-sm font-sans">Phones Bought</p>
                </div>
                <div>
                  <p className="font-[var(--font-clash)] text-amber text-2xl font-semibold">500+</p>
                  <p className="text-white/50 text-sm font-sans">Happy Sellers</p>
                </div>
                <div>
                  <p className="font-[var(--font-clash)] text-amber text-2xl font-semibold">Same Day</p>
                  <p className="text-white/50 text-sm font-sans">Payment</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column - Device Cards */}
          <div className="hidden lg:flex items-center justify-center relative h-[400px]">
            {/* Back left card - MacBook */}
            <div
              className="absolute w-[200px] h-[160px] rounded-[20px] p-6 flex flex-col items-center justify-center gap-3"
              style={{
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.1)",
                backdropFilter: "blur(10px)",
                transform: "rotate(-8deg) translateX(-60px) translateY(-20px)",
                opacity: 0.5,
              }}
            >
              <Laptop className="w-12 h-12 text-white/60" />
              <span className="text-white/60 text-sm font-sans">MacBook</span>
            </div>

            {/* Back right card - Android */}
            <div
              className="absolute w-[200px] h-[160px] rounded-[20px] p-6 flex flex-col items-center justify-center gap-3"
              style={{
                background: "rgba(255,255,255,0.06)",
                border: "1px solid rgba(255,255,255,0.1)",
                backdropFilter: "blur(10px)",
                transform: "rotate(6deg) translateX(60px) translateY(-40px)",
                opacity: 0.4,
              }}
            >
              <Tablet className="w-12 h-12 text-white/60" />
              <span className="text-white/60 text-sm font-sans">Android</span>
            </div>

            {/* Front center card - iPhone */}
            <div
              className="absolute w-[240px] h-[200px] rounded-[20px] p-6 flex flex-col items-center justify-center gap-3 z-10"
              style={{
                background: "rgba(255,255,255,0.08)",
                border: "2px solid rgba(245,158,11,0.5)",
                backdropFilter: "blur(10px)",
              }}
            >
              <Smartphone className="w-14 h-14 text-amber" />
              <span className="text-white font-semibold font-sans">iPhone 15 Pro</span>
              <p className="font-[var(--font-clash)] text-amber text-3xl font-bold">$650–$720</p>
              <span className="text-white/50 text-xs font-sans">Estimated offer</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
