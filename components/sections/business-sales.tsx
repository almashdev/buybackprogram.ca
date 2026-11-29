"use client"

import { Honeypot } from "@/components/honeypot"
import { HONEYPOT_FIELD, honeypotValue } from "@/lib/honeypot"
import { useState } from "react"
import { Check, MessageCircle } from "lucide-react"

const benefits = [
  { title: "10 to 500+ devices", description: "Any volume, handled efficiently" },
  { title: "Simple agreements", description: "Clear paperwork, no hassle" },
  { title: "Lump sum payment", description: "One transaction, paid fast" },
  { title: "GTA pickup available", description: "We come to your office or warehouse" },
  { title: "All industries welcome", description: "Offices, retail, healthcare, construction, schools" }
]

const deviceCountOptions = ["10–25", "25–50", "50–100", "100–250", "250+"]

export function BusinessSalesSection() {
  const [formData, setFormData] = useState({
    companyName: "",
    contactName: "",
    email: "",
    phone: "",
    deviceCount: "",
    deviceTypes: "",
    notes: ""
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const form = e.currentTarget as HTMLFormElement
    setIsSubmitting(true)
    setError(null)
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          [HONEYPOT_FIELD]: honeypotValue(form),
          form: "business_sale",
          name: formData.contactName,
          email: formData.email,
          phone: formData.phone,
          inquiry: formData.deviceTypes,
          form_data: {
            companyName: formData.companyName,
            deviceCount: formData.deviceCount,
            notes: formData.notes
          }
        })
      })
      if (res.status === 201) {
        setSubmitted(true)
      } else {
        const data = await res.json().catch(() => ({}))
        setError(data.error || "Something went wrong. Please try again.")
      }
    } catch {
      setError("Something went wrong. Please try again.")
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section id="business-sales" className="bg-navy py-24 px-8 relative overflow-hidden">
      {/* Grid texture */}
      <div className="absolute inset-0 grid-texture" />

      <div className="relative max-w-[1100px] mx-auto">
        <div className="grid lg:grid-cols-2 gap-12">
          {/* Left Column - Info */}
          <div>
            <span className="inline-block text-amber text-sm font-semibold tracking-wide uppercase mb-3">
              Corporate & Bulk
            </span>
            <h2 className="font-[var(--font-clash)] text-white text-3xl md:text-4xl font-semibold mb-4">
              Retiring Corporate Devices?
            </h2>
            <p className="text-white/60 mb-8 max-w-md leading-relaxed">
              {"We buy phones, tablets, and laptops in bulk from businesses ending corporate plans. We've worked with companies across construction, finance, healthcare, hospitality, retail, and more."}
            </p>

            {/* Benefits */}
            <div className="space-y-4 mb-8">
              {benefits.map((benefit) => (
                <div key={benefit.title} className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded bg-amber flex items-center justify-center flex-shrink-0 mt-0.5">
                    <Check className="w-4 h-4 text-navy" />
                  </div>
                  <div>
                    <span className="text-white font-medium">{benefit.title}</span>
                    <span className="text-white/50">: {benefit.description}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* WhatsApp CTA */}
            <a
              href="https://wa.me/16475753377"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-4 bg-whatsapp rounded-xl p-5 text-white hover:opacity-90 transition-opacity"
            >
              <MessageCircle className="w-8 h-8" />
              <div>
                <p className="font-semibold">Call or WhatsApp Us Directly</p>
                <p className="text-white/80 text-sm">+1 (647) 575-3377</p>
              </div>
            </a>
          </div>

          {/* Right Column - Form */}
          <div
            className="rounded-2xl p-8"
            style={{
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.1)"
            }}
          >
            <h3 className="font-[var(--font-clash)] text-white text-xl font-semibold mb-6">
              Request a Bulk Quote
            </h3>

            {submitted ? (
              <div className="text-center py-8">
                <p className="text-white font-semibold text-lg mb-2">Quote request received!</p>
                <p className="text-white/60">We'll be in touch shortly to discuss your devices.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid md:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-2">Company Name</label>
                    <input
                      type="text"
                      name="companyName"
                      value={formData.companyName}
                      onChange={handleChange}
                      required
                      className="w-full px-4 py-3 rounded-lg border border-white/10 bg-white/5 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-amber"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-2">Contact Name</label>
                    <input
                      type="text"
                      name="contactName"
                      value={formData.contactName}
                      onChange={handleChange}
                      required
                      className="w-full px-4 py-3 rounded-lg border border-white/10 bg-white/5 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-amber"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-white/70 mb-2">Email</label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 rounded-lg border border-white/10 bg-white/5 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-amber"
                  />
                </div>

                <div className="grid md:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-2">Phone</label>
                    <input
                      type="tel"
                      name="phone"
                      value={formData.phone}
                      onChange={handleChange}
                      required
                      className="w-full px-4 py-3 rounded-lg border border-white/10 bg-white/5 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-amber"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-white/70 mb-2">Est. Number of Devices</label>
                    <select
                      name="deviceCount"
                      value={formData.deviceCount}
                      onChange={handleChange}
                      required
                      className="w-full px-4 py-3 rounded-lg border border-white/10 bg-white/5 text-white focus:outline-none focus:ring-2 focus:ring-amber"
                    >
                      <option value="" className="bg-navy">Select range</option>
                      {deviceCountOptions.map((count) => (
                        <option key={count} value={count} className="bg-navy">{count}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-white/70 mb-2">Device Types</label>
                  <input
                    type="text"
                    name="deviceTypes"
                    value={formData.deviceTypes}
                    onChange={handleChange}
                    placeholder="e.g. iPhone 12s, Samsung S21s, iPads..."
                    required
                    className="w-full px-4 py-3 rounded-lg border border-white/10 bg-white/5 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-amber"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-white/70 mb-2">Notes (optional)</label>
                  <textarea
                    name="notes"
                    value={formData.notes}
                    onChange={handleChange}
                    rows={3}
                    className="w-full px-4 py-3 rounded-lg border border-white/10 bg-white/5 text-white placeholder:text-white/30 focus:outline-none focus:ring-2 focus:ring-amber resize-none"
                  />
                </div>

                {error && (
                  <p className="text-red-400 text-sm">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-amber text-navy font-semibold py-4 rounded-lg hover:bg-amber-light transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? "Submitting…" : "Request Bulk Quote →"}
                </button>
              <Honeypot />
</form>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
