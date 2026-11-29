"use client"

import { Honeypot } from "@/components/honeypot"
import { HONEYPOT_FIELD, honeypotValue } from "@/lib/honeypot"
import { useState } from "react"
import { Mail, Phone, MapPin, MessageCircle } from "lucide-react"

const contactInfo = [
  { icon: Mail, label: "sales@buybackprogram.ca", href: "mailto:sales@buybackprogram.ca" },
  { icon: Phone, label: "+1 (647) 575-3377", href: "tel:+16475753377" },
  { icon: MapPin, label: "Toronto & the Greater Toronto Area", href: null }
]

export function ContactSection() {
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    message: ""
  })
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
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
          form: "contact",
          name: formData.name,
          email: formData.email,
          phone: "",
          inquiry: formData.message,
          form_data: {}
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
    <section id="contact" className="bg-secondary py-24 px-8">
      <div className="max-w-[1100px] mx-auto">
        <div className="grid lg:grid-cols-2 gap-12">
          {/* Left Column - Info */}
          <div>
            <span className="inline-block text-amber text-sm font-semibold tracking-wide uppercase mb-3">
              Contact
            </span>
            <h2 className="font-[var(--font-clash)] text-navy text-3xl md:text-4xl font-semibold mb-4">
              Get in Touch
            </h2>
            <p className="text-grey-text mb-8 max-w-md">
              Have questions? Reach out and we'll get back to you as soon as possible.
            </p>

            {/* Contact Info */}
            <div className="space-y-4 mb-8">
              {contactInfo.map((item) => (
                <div key={item.label} className="flex items-center gap-3">
                  <item.icon className="w-5 h-5 text-amber" />
                  {item.href ? (
                    <a href={item.href} className="text-grey-text hover:text-navy transition-colors">
                      {item.label}
                    </a>
                  ) : (
                    <span className="text-grey-text">{item.label}</span>
                  )}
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
                <p className="font-semibold">WhatsApp Us Now</p>
                <p className="text-white/80 text-sm">Fastest way to get a response</p>
              </div>
            </a>
          </div>

          {/* Right Column - Form */}
          <div className="bg-card rounded-2xl border border-border p-8 shadow-sm">
            <h3 className="font-[var(--font-clash)] text-navy text-xl font-semibold mb-6">
              Send a Message
            </h3>

            {submitted ? (
              <div className="text-center py-8">
                <p className="text-navy font-semibold text-lg mb-2">Message sent!</p>
                <p className="text-grey-text">We'll get back to you as soon as possible.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-5">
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
                </div>

                <div>
                  <label className="block text-sm font-medium text-navy mb-2">Message</label>
                  <textarea
                    name="message"
                    value={formData.message}
                    onChange={handleChange}
                    rows={4}
                    required
                    className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber resize-none"
                  />
                </div>

                {error && (
                  <p className="text-red-500 text-sm">{error}</p>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full bg-amber text-navy font-semibold py-4 rounded-lg hover:bg-amber-light transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? "Sending…" : "Send Message"}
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
