"use client"

import { useState } from "react"
import { Zap, CreditCard, MapPin, MessageCircle } from "lucide-react"

const infoItems = [
  {
    icon: Zap,
    title: "Response within 2 hours",
    description: "We confirm your offer fast — no delays"
  },
  {
    icon: CreditCard,
    title: "Multiple payment methods",
    description: "Cash, e-transfer, crypto, or cheque"
  },
  {
    icon: MapPin,
    title: "Toronto & GTA",
    description: "Local pickup or ship anywhere in Canada"
  }
]

const paymentMethods = [
  { icon: "💵", label: "Cash" },
  { icon: "📲", label: "Interac" },
  { icon: "₿", label: "Crypto" },
  { icon: "📄", label: "Cheque" }
]

const storageOptions = ["64GB", "128GB", "256GB", "512GB", "1TB"]
const conditionOptions = ["Like New", "Good", "Fair", "Damaged"]

export function LeadFormSection() {
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    email: "",
    deviceModel: "",
    storage: "",
    condition: "",
    notes: ""
  })

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value })
  }

  return (
    <section id="get-offer" className="bg-secondary py-24 px-8">
      <div className="max-w-[1100px] mx-auto">
        <div className="grid lg:grid-cols-2 gap-12">
          {/* Left Column - Info */}
          <div>
            <span className="inline-block text-amber text-sm font-semibold tracking-wide uppercase mb-3">
              Sell Your Device
            </span>
            <h2 className="font-[var(--font-clash)] text-navy text-3xl md:text-4xl font-semibold mb-4">
              Ready to Sell?
            </h2>
            <p className="text-grey-text mb-8 max-w-md">
              {"Submit your details and we'll confirm your final offer, usually within 2 hours."}
            </p>

            {/* Info Items */}
            <div className="space-y-4 mb-8">
              {infoItems.map((item) => (
                <div key={item.title} className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-lg bg-amber/10 flex items-center justify-center flex-shrink-0">
                    <item.icon className="w-6 h-6 text-amber" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-navy">{item.title}</h3>
                    <p className="text-grey-text text-sm">{item.description}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Payment Methods */}
            <div className="flex flex-wrap gap-2 mb-6">
              {paymentMethods.map((method) => (
                <span
                  key={method.label}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-muted border border-border text-grey-text text-sm"
                >
                  <span>{method.icon}</span>
                  {method.label}
                </span>
              ))}
            </div>

            {/* WhatsApp CTA */}
            <a
              href="https://wa.me/16475753377"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-4 bg-whatsapp rounded-xl p-5 text-white hover:opacity-90 transition-opacity"
            >
              <MessageCircle className="w-8 h-8" />
              <div>
                <p className="font-semibold">Message us on WhatsApp</p>
                <p className="text-white/80 text-sm">+1 (647) 575-3377 — Fast response</p>
              </div>
            </a>
          </div>

          {/* Right Column - Form */}
          <div className="bg-card rounded-2xl border border-border p-8 shadow-sm">
            <h3 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-6">
              Individual Device Sale
            </h3>

            <form
              action="https://formspree.io/f/PLACEHOLDER"
              method="POST"
              className="space-y-5"
            >
              <input type="hidden" name="_replyto" value="sales@buybackprogram.ca" />

              <div className="grid md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-medium text-navy mb-2">Name</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-navy mb-2">Phone Number</label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-navy mb-2">Email</label>
                <input
                  type="email"
                  name="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber"
                />
              </div>

              <div className="grid md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-sm font-medium text-navy mb-2">Device Model</label>
                  <input
                    type="text"
                    name="deviceModel"
                    value={formData.deviceModel}
                    onChange={handleChange}
                    placeholder="e.g. iPhone 14 Pro"
                    required
                    className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy placeholder:text-grey-text/50 focus:outline-none focus:ring-2 focus:ring-amber"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-navy mb-2">Storage</label>
                  <select
                    name="storage"
                    value={formData.storage}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber"
                  >
                    <option value="">Select storage</option>
                    {storageOptions.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-navy mb-2">Condition</label>
                <select
                  name="condition"
                  value={formData.condition}
                  onChange={handleChange}
                  required
                  className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber"
                >
                  <option value="">Select condition</option>
                  {conditionOptions.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-navy mb-2">Notes (optional)</label>
                <textarea
                  name="notes"
                  value={formData.notes}
                  onChange={handleChange}
                  rows={3}
                  placeholder="Any cracks, issues, accessories included..."
                  className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy placeholder:text-grey-text/50 focus:outline-none focus:ring-2 focus:ring-amber resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full bg-amber text-navy font-semibold py-4 rounded-lg hover:bg-amber-light transition-colors"
              >
                Request My Offer →
              </button>

              <p className="text-grey-text text-xs text-center">
                We typically respond within 2 hours. Payment via cash, Interac, crypto, or cheque.
              </p>
            </form>
          </div>
        </div>
      </div>
    </section>
  )
}
