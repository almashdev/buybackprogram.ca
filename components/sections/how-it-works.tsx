const steps = [
  {
    number: "01",
    icon: "📋",
    title: "Enter Device Details",
    description: "Use our estimator tool to enter your device type, model, storage, and condition."
  },
  {
    number: "02",
    icon: "💬",
    title: "Get an Instant Estimate",
    description: "Receive an estimated offer range immediately — no signup required."
  },
  {
    number: "03",
    icon: "🚗",
    title: "Drop Off or Ship",
    description: "Bring your device to us in Toronto/GTA, or ship it. We inspect and confirm the final offer."
  },
  {
    number: "04",
    icon: "💰",
    title: "Get Paid Same Day",
    description: "Choose your payment method — cash, Interac e-transfer, crypto, or cheque. Paid same day."
  }
]

export function HowItWorksSection() {
  return (
    <section id="how-it-works" className="bg-card py-24 px-8">
      <div className="max-w-[1100px] mx-auto">
        {/* Header */}
        <div className="mb-12">
          <span className="inline-block text-amber text-sm font-semibold tracking-wide uppercase mb-3">
            How It Works
          </span>
          <h2 className="font-[var(--font-clash)] text-navy text-3xl md:text-4xl font-semibold">
            Simple. Fast. Done.
          </h2>
        </div>

        {/* Steps Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((step) => (
            <div
              key={step.number}
              className="group bg-card border border-border rounded-xl p-6 hover:border-amber hover:shadow-[0_4px_20px_rgba(245,158,11,0.1)] transition-all"
            >
              <span className="text-amber text-xs font-semibold uppercase tracking-wider">
                Step {step.number}
              </span>
              <div className="text-3xl mt-4 mb-4">{step.icon}</div>
              <h3 className="font-[var(--font-clash)] text-navy font-semibold mb-2">
                {step.title}
              </h3>
              <p className="text-grey-text text-sm leading-relaxed">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
