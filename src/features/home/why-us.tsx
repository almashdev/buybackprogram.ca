const trustItems = [
  {
    icon: "⚡",
    title: "Same-Day Payment",
    description: "Cash or Interac e-transfer the same day your device is inspected. No delays, no excuses."
  },
  {
    icon: "💰",
    title: "Fair Market Offers",
    description: "Our offers are based on real current resale values — not lowball numbers."
  },
  {
    icon: "🔨",
    title: "We Buy Damaged Too",
    description: "Cracked screen? Water damage? We still make an offer. No device is too broken."
  },
  {
    icon: "🚗",
    title: "Local Toronto Pickup",
    description: "Drop off in person or we come to you across the GTA. No need to ship."
  },
  {
    icon: "🔒",
    title: "Safe & Secure",
    description: "Legit business. Receipts provided. Your data is wiped before any device is resold."
  },
  {
    icon: "📦",
    title: "No Listing Hassle",
    description: "Skip Facebook Marketplace and Kijiji. Sell in minutes without dealing with strangers."
  }
]

export function WhyUsSection() {
  return (
    <section id="why-us" className="bg-card py-24 px-8">
      <div className="max-w-[1100px] mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <span className="inline-block text-amber text-sm font-semibold tracking-wide uppercase mb-3">
            Why BuyBackProgram
          </span>
          <h2 className="font-[var(--font-clash)] text-navy text-3xl md:text-4xl font-semibold mb-4">
            The Fastest Way to Sell Your Device
          </h2>
          <p className="text-grey-text max-w-lg mx-auto">
            No listings. No strangers. No waiting weeks for a buyer.
          </p>
        </div>

        {/* Trust Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {trustItems.map((item) => (
            <div
              key={item.title}
              className="group bg-card border border-border rounded-xl p-6 hover:border-amber hover:shadow-[0_4px_20px_rgba(245,158,11,0.1)] transition-all"
            >
              <div className="text-3xl mb-4">{item.icon}</div>
              <h3 className="font-[var(--font-clash)] text-navy font-semibold mb-2">
                {item.title}
              </h3>
              <p className="text-grey-text text-sm leading-relaxed">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
