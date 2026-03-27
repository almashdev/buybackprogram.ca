"use client"

import { useState, useMemo, useEffect } from "react"

const deviceModels: Record<string, string[]> = {
  iPhone: [
    "iPhone 16 Pro Max", "iPhone 16 Pro", "iPhone 16 Plus", "iPhone 16",
    "iPhone 15 Pro Max", "iPhone 15 Pro", "iPhone 15 Plus", "iPhone 15",
    "iPhone 14 Pro Max", "iPhone 14 Pro", "iPhone 14 Plus", "iPhone 14",
    "iPhone 13 Pro Max", "iPhone 13 Pro", "iPhone 13", "iPhone 13 Mini",
    "iPhone 12 Pro Max", "iPhone 12 Pro", "iPhone 12", "iPhone 12 Mini",
    "iPhone 11 Pro Max", "iPhone 11 Pro", "iPhone 11",
    "iPhone SE (3rd Gen)", "iPhone SE (2nd Gen)"
  ],
  iPad: [
    "iPad Pro 13\" M4", "iPad Pro 11\" M4", "iPad Air 13\" M2", "iPad Air 11\" M2",
    "iPad Mini 7", "iPad 10th Gen", "iPad 9th Gen",
    "iPad Pro 12.9\" M2", "iPad Pro 11\" M2"
  ],
  MacBook: [
    "MacBook Pro 16\" M4", "MacBook Pro 14\" M4", "MacBook Air 15\" M3", "MacBook Air 13\" M3",
    "MacBook Pro 16\" M3", "MacBook Pro 14\" M3", "MacBook Air M2", "MacBook Pro 13\" M2",
    "MacBook Air M1", "MacBook Pro 13\" M1"
  ],
  Samsung: [
    "Galaxy S24 Ultra", "Galaxy S24+", "Galaxy S24",
    "Galaxy S23 Ultra", "Galaxy S23+", "Galaxy S23",
    "Galaxy S22 Ultra", "Galaxy S22+", "Galaxy S22",
    "Galaxy A54", "Galaxy A34", "Galaxy Z Fold 5", "Galaxy Z Flip 5"
  ],
  "Google Pixel": [
    "Pixel 9 Pro XL", "Pixel 9 Pro", "Pixel 9",
    "Pixel 8 Pro", "Pixel 8", "Pixel 7 Pro", "Pixel 7", "Pixel 6 Pro", "Pixel 6"
  ],
  "Other Android": [
    "OnePlus 12", "OnePlus 11", "Motorola Edge 50", "Motorola Edge 40",
    "Sony Xperia 1 VI", "Other"
  ]
}

const basePrices: Record<string, number> = {
  "iPhone 16 Pro Max": 950, "iPhone 16 Pro": 850, "iPhone 16 Plus": 720, "iPhone 16": 650,
  "iPhone 15 Pro Max": 800, "iPhone 15 Pro": 700, "iPhone 15 Plus": 580, "iPhone 15": 520,
  "iPhone 14 Pro Max": 650, "iPhone 14 Pro": 570, "iPhone 14 Plus": 460, "iPhone 14": 420,
  "iPhone 13 Pro Max": 520, "iPhone 13 Pro": 450, "iPhone 13": 360, "iPhone 13 Mini": 300,
  "iPhone 12 Pro Max": 400, "iPhone 12 Pro": 340, "iPhone 12": 270, "iPhone 12 Mini": 230,
  "iPhone 11 Pro Max": 300, "iPhone 11 Pro": 260, "iPhone 11": 200,
  "iPhone SE (3rd Gen)": 220, "iPhone SE (2nd Gen)": 140,
  "iPad Pro 13\" M4": 900, "iPad Pro 11\" M4": 750, "iPad Air 13\" M2": 650, "iPad Air 11\" M2": 520,
  "iPad Mini 7": 430, "iPad 10th Gen": 350, "iPad 9th Gen": 220,
  "iPad Pro 12.9\" M2": 800, "iPad Pro 11\" M2": 650,
  "MacBook Pro 16\" M4": 2000, "MacBook Pro 14\" M4": 1700, "MacBook Air 15\" M3": 1100, "MacBook Air 13\" M3": 900,
  "MacBook Pro 16\" M3": 1800, "MacBook Pro 14\" M3": 1500, "MacBook Air M2": 750, "MacBook Pro 13\" M2": 700,
  "MacBook Air M1": 600, "MacBook Pro 13\" M1": 550,
  "Galaxy S24 Ultra": 700, "Galaxy S24+": 580, "Galaxy S24": 480,
  "Galaxy S23 Ultra": 570, "Galaxy S23+": 460, "Galaxy S23": 380,
  "Galaxy S22 Ultra": 450, "Galaxy S22+": 360, "Galaxy S22": 290,
  "Galaxy A54": 200, "Galaxy A34": 150, "Galaxy Z Fold 5": 900, "Galaxy Z Flip 5": 500,
  "Pixel 9 Pro XL": 620, "Pixel 9 Pro": 550, "Pixel 9": 440,
  "Pixel 8 Pro": 480, "Pixel 8": 360, "Pixel 7 Pro": 360, "Pixel 7": 270, "Pixel 6 Pro": 280, "Pixel 6": 200,
  "OnePlus 12": 400, "OnePlus 11": 300, "Motorola Edge 50": 250, "Motorola Edge 40": 200,
  "Sony Xperia 1 VI": 500, "Other": 180
}

const conditionMultipliers: Record<string, number> = {
  "like-new": 1.0,
  "good": 0.85,
  "fair": 0.68,
  "damaged": 0.45
}

const storageMultipliers: Record<string, number> = {
  "64GB": 0.93,
  "128GB": 1.0,
  "256GB": 1.08,
  "512GB": 1.16,
  "1TB": 1.25
}

const carrierMultipliers: Record<string, number> = {
  "unlocked": 1.0,
  "locked": 0.90
}

const conditions = [
  { id: "like-new", label: "Like New", icon: "✨" },
  { id: "good", label: "Good", icon: "👍" },
  { id: "fair", label: "Fair", icon: "🔧" },
  { id: "damaged", label: "Damaged", icon: "🔨" }
]

const quantities = ["1", "2–5", "6–10", "10+ (Bulk)"]

const badges = [
  { icon: "📱", label: "iPhones" },
  { icon: "🤖", label: "Android" },
  { icon: "📟", label: "iPads" },
  { icon: "💻", label: "MacBooks" },
  { icon: "🔨", label: "Damaged Devices" },
  { icon: "📦", label: "Bulk / Business" }
]

export function EstimatorSection() {
  const [deviceType, setDeviceType] = useState("")
  const [model, setModel] = useState("")
  const [storage, setStorage] = useState("")
  const [carrier, setCarrier] = useState("")
  const [condition, setCondition] = useState("")
  const [quantity, setQuantity] = useState("1")
  const [showResult, setShowResult] = useState(false)
  const [apiPrices, setApiPrices] = useState<any[]>([])

  useEffect(() => {
    fetch("/api/pricing")
      .then((r) => r.json())
      .then(({ data }) => { if (data?.length) setApiPrices(data) })
      .catch(() => {})
  }, [])

  const progress = useMemo(() => {
    let steps = 0
    if (deviceType) steps++
    if (model) steps++
    if (storage && carrier && condition) steps++
    return steps
  }, [deviceType, model, storage, carrier, condition])

  const availableModels = deviceType ? deviceModels[deviceType] || [] : []

  const calculateEstimate = () => {
    if (!model || !storage || !carrier || !condition) return null

    // Try to find a matching entry from the API pricing table
    const storageNum = parseInt(storage)
    const apiMatch = apiPrices.find(
      (p) =>
        p.model === model &&
        p.condition === condition &&
        (p.storage_gb === storageNum || p.storage_gb === null) &&
        (p.carrier === carrier || p.carrier === null || p.carrier === undefined)
    ) ?? apiPrices.find((p) => p.model === model && p.condition === condition)

    const basePrice = apiMatch ? Number(apiMatch.base_price_cad) : (basePrices[model] || 180)
    const conditionMult = apiMatch ? 1 : (conditionMultipliers[condition] || 1)
    const storageMult = apiMatch ? 1 : (storageMultipliers[storage] || 1)
    const carrierMult = apiMatch ? 1 : (carrierMultipliers[carrier] || 1)

    const result = basePrice * conditionMult * storageMult * carrierMult
    const low = Math.round((result * 0.92) / 5) * 5
    const high = Math.round((result * 1.05) / 5) * 5

    return { low, high }
  }

  const estimate = calculateEstimate()
  const isBulk = quantity === "10+ (Bulk)"

  const handleCalculate = () => {
    if (deviceType && model && storage && carrier && condition) {
      setShowResult(true)
    }
  }

  const handleScroll = (href: string) => {
    const element = document.querySelector(href)
    if (element) {
      element.scrollIntoView({ behavior: "smooth" })
    }
  }

  return (
    <section id="estimator" className="bg-secondary py-24 px-8">
      <div className="max-w-[680px] mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <span className="inline-block text-amber text-sm font-semibold tracking-wide uppercase mb-3">
            Instant Estimate
          </span>
          <h2 className="font-[var(--font-clash)] text-navy text-3xl md:text-4xl font-semibold mb-4">
            {"What's Your Device Worth?"}
          </h2>
          <p className="text-grey-text max-w-lg mx-auto">
            Enter your device details below and get an estimated offer in seconds. No commitment required.
          </p>
        </div>

        {/* Estimator Card */}
        <div className="bg-card rounded-2xl border border-border p-8 shadow-[0_4px_40px_rgba(15,27,45,0.08)]">
          {/* Progress Bar */}
          <div className="flex gap-2 mb-8">
            {[1, 2, 3].map((step) => (
              <div
                key={step}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  step <= progress ? "bg-amber" : "bg-border"
                }`}
              />
            ))}
          </div>

          {/* Form */}
          <div className="grid md:grid-cols-2 gap-5">
            {/* Device Type */}
            <div>
              <label className="block text-sm font-medium text-navy mb-2">Device Type</label>
              <select
                value={deviceType}
                onChange={(e) => {
                  setDeviceType(e.target.value)
                  setModel("")
                  setShowResult(false)
                }}
                className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber"
              >
                <option value="">Select device type</option>
                {Object.keys(deviceModels).map((type) => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>

            {/* Model */}
            <div>
              <label className="block text-sm font-medium text-navy mb-2">Model</label>
              <select
                value={model}
                onChange={(e) => {
                  setModel(e.target.value)
                  setShowResult(false)
                }}
                disabled={!deviceType}
                className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber disabled:opacity-50"
              >
                <option value="">Select model</option>
                {availableModels.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>

            {/* Storage */}
            <div>
              <label className="block text-sm font-medium text-navy mb-2">Storage</label>
              <select
                value={storage}
                onChange={(e) => {
                  setStorage(e.target.value)
                  setShowResult(false)
                }}
                className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber"
              >
                <option value="">Select storage</option>
                {Object.keys(storageMultipliers).map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>

            {/* Carrier */}
            <div>
              <label className="block text-sm font-medium text-navy mb-2">Carrier Locked?</label>
              <select
                value={carrier}
                onChange={(e) => {
                  setCarrier(e.target.value)
                  setShowResult(false)
                }}
                className="w-full px-4 py-3 rounded-lg border border-border bg-card text-navy focus:outline-none focus:ring-2 focus:ring-amber"
              >
                <option value="">Select option</option>
                <option value="unlocked">Unlocked</option>
                <option value="locked">Carrier Locked</option>
              </select>
            </div>

            {/* Condition */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-navy mb-2">Condition</label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {conditions.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      setCondition(c.id)
                      setShowResult(false)
                    }}
                    className={`px-4 py-3 rounded-lg border text-sm font-medium transition-all ${
                      condition === c.id
                        ? "border-amber bg-amber/10 text-navy"
                        : "border-border bg-card text-grey-text hover:border-amber/50"
                    }`}
                  >
                    <span className="mr-2">{c.icon}</span>
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quantity */}
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-navy mb-2">How many devices?</label>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {quantities.map((q) => (
                  <button
                    key={q}
                    onClick={() => setQuantity(q)}
                    className={`px-4 py-3 rounded-lg border text-sm font-medium transition-all ${
                      quantity === q
                        ? "border-amber bg-amber/10 text-navy"
                        : "border-border bg-card text-grey-text hover:border-amber/50"
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Calculate Button */}
          <button
            onClick={handleCalculate}
            disabled={!deviceType || !model || !storage || !carrier || !condition}
            className="w-full mt-8 bg-amber text-navy font-semibold py-4 rounded-lg hover:bg-amber-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Calculate My Estimate →
          </button>

          {/* Result */}
          {showResult && estimate && (
            <div className="mt-6 bg-navy rounded-xl p-8 text-center animate-fade-up">
              <p className="text-grey-text text-xs uppercase tracking-wider mb-2">ESTIMATED OFFER</p>
              {isBulk ? (
                <>
                  <p className="font-[var(--font-clash)] text-amber text-4xl md:text-5xl font-bold mb-4">
                    Bulk Quote
                  </p>
                  <p className="text-white/60 text-sm mb-6">
                    For 10+ devices we provide a custom bulk quote.
                  </p>
                  <button
                    onClick={() => handleScroll("#business-sales")}
                    className="bg-amber text-navy font-semibold px-8 py-3 rounded-lg hover:bg-amber-light transition-colors"
                  >
                    Request Bulk Quote
                  </button>
                </>
              ) : (
                <>
                  <p className="font-[var(--font-clash)] text-amber text-4xl md:text-5xl font-bold mb-4">
                    ${estimate.low} – ${estimate.high}
                  </p>
                  <p className="text-white/60 text-sm mb-6">
                    This is an estimate. Final offer confirmed after inspection.
                  </p>
                  <button
                    onClick={() => handleScroll("#get-offer")}
                    className="bg-amber text-navy font-semibold px-8 py-3 rounded-lg hover:bg-amber-light transition-colors"
                  >
                    Claim This Offer
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Badges */}
        <div className="flex flex-wrap justify-center gap-3 mt-8">
          {badges.map((badge) => (
            <span
              key={badge.label}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-amber bg-amber/5 text-navy text-sm"
            >
              <span>{badge.icon}</span>
              {badge.label}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
