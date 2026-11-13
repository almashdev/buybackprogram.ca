"use client"

export function CTABanner() {
  const handleScroll = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    const element = document.querySelector("#estimator")
    if (element) {
      element.scrollIntoView({ behavior: "smooth" })
    }
  }

  return (
    <section className="bg-navy py-24 px-8 relative overflow-hidden">
      {/* Amber glow */}
      <div className="absolute inset-0 amber-glow-center" />

      <div className="relative max-w-[800px] mx-auto text-center">
        <h2 className="font-[var(--font-clash)] text-white text-[clamp(2rem,4vw,3rem)] font-semibold mb-4">
          Turn Your Old Device Into{" "}
          <span className="text-amber">Cash Today</span>
        </h2>
        <p className="text-white/60 mb-8 max-w-md mx-auto">
          Fast offers. Same-day payment. No listings, no hassle.
        </p>
        <a
          href="#estimator"
          onClick={handleScroll}
          className="inline-block bg-amber text-navy font-semibold px-8 py-4 rounded-lg hover:bg-amber-light transition-colors text-lg"
        >
          Get an Estimate →
        </a>
      </div>
    </section>
  )
}
