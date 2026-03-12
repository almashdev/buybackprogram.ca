"use client"

import { useState } from "react"
import { Plus, X } from "lucide-react"

const faqs = [
  {
    question: "How quickly will I receive an offer?",
    answer: "If you use the estimator, you get an instant range right away. After submitting the lead form, we typically confirm your final offer within 2 hours during business hours."
  },
  {
    question: "How do I get paid?",
    answer: "We offer cash, Interac e-transfer, cryptocurrency (BTC, ETH, USDC, and more), and cheque. Payment is made same day once we've inspected and confirmed the device."
  },
  {
    question: "What devices do you buy?",
    answer: "We buy iPhones, Samsung and Google Android phones, iPads, and MacBooks. We do not currently buy smartwatches or earbuds. If you're unsure, just message us."
  },
  {
    question: "Do you buy damaged or cracked phones?",
    answer: "Yes. We buy devices in all conditions — cracked screens, water damage, and everything in between. The offer will reflect the condition, but we'll always make one."
  },
  {
    question: "Can I sell multiple phones at once?",
    answer: "Absolutely. Whether you have 2 or 200 devices, we handle multi-unit sales. For 6+ devices, use the Business Sales section for a bulk quote."
  },
  {
    question: "Do you serve areas outside Toronto?",
    answer: "We serve the full GTA — Toronto, Mississauga, Brampton, North York, Scarborough, Markham, and surrounding areas. For other Ontario locations, we accept shipped devices."
  },
  {
    question: "I'm a business — how does the bulk process work?",
    answer: "Fill out the bulk inquiry form or call/WhatsApp us directly. We'll assess your device types and quantities, issue a quote, arrange pickup from your location, inspect everything, and send one consolidated payment."
  },
  {
    question: "Is my data safe?",
    answer: "All devices are fully wiped before they're resold. We recommend doing a factory reset before dropping off, but even if you don't, we'll ensure your data is cleared."
  }
]

export function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(null)

  return (
    <section id="faq" className="bg-card py-24 px-8">
      <div className="max-w-[720px] mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <span className="inline-block text-amber text-sm font-semibold tracking-wide uppercase mb-3">
            FAQ
          </span>
          <h2 className="font-[var(--font-clash)] text-navy text-3xl md:text-4xl font-semibold">
            Common Questions
          </h2>
        </div>

        {/* FAQ List */}
        <div className="divide-y divide-border">
          {faqs.map((faq, index) => (
            <div key={index} className="py-5">
              <button
                onClick={() => setOpenIndex(openIndex === index ? null : index)}
                className="w-full flex items-center justify-between text-left gap-4"
              >
                <span className="font-semibold text-navy">{faq.question}</span>
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-muted flex items-center justify-center">
                  {openIndex === index ? (
                    <X className="w-4 h-4 text-grey-text" />
                  ) : (
                    <Plus className="w-4 h-4 text-grey-text" />
                  )}
                </span>
              </button>
              <div
                className={`grid transition-all duration-300 ease-in-out ${
                  openIndex === index ? "grid-rows-[1fr] opacity-100 mt-3" : "grid-rows-[0fr] opacity-0"
                }`}
              >
                <div className="overflow-hidden">
                  <p className="text-grey-text text-sm leading-relaxed pr-10">
                    {faq.answer}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
