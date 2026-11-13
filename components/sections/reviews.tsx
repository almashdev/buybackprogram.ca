import { Star } from "lucide-react"

const reviews = [
  {
    initials: "MR",
    name: "Mohammed R.",
    location: "Mississauga",
    context: "sold iPhone 13 Pro",
    text: "Sold my iPhone 13 Pro in under an hour. Got more than I expected and was paid via e-transfer on the spot. Way easier than listing it myself on Kijiji."
  },
  {
    initials: "KT",
    name: "Kristine T.",
    location: "Toronto",
    context: "Operations Manager",
    text: "Our company retired 45 employee phones at the end of our Bell contract. They handled everything cleanly, gave us a fair lump sum, and picked up from our office. Would 100% use again."
  },
  {
    initials: "DL",
    name: "David L.",
    location: "North York",
    context: "sold Samsung S22",
    text: "Had a cracked Samsung S22 and expected almost nothing for it. Got $180 cash same day — totally surprised. Honestly the easiest transaction I've ever done."
  },
  {
    initials: "AS",
    name: "Amir S.",
    location: "Brampton",
    context: "sold 3 iPhones",
    text: "I had three old iPhones sitting in a drawer doing nothing. Sold all three in one visit, got paid in crypto which was perfect for me. Super professional."
  },
  {
    initials: "JP",
    name: "Jessica P.",
    location: "Scarborough",
    context: "sold MacBook Air",
    text: "I tried Facebook Marketplace for two weeks with lowballers and no-shows. Came here, got a fair offer in 10 minutes, paid immediately. Should've done this from the start."
  },
  {
    initials: "RB",
    name: "Ryan B.",
    location: "GTA",
    context: "IT Coordinator, School Board, sold 80 iPads",
    text: "We cleared out 80 iPads from our old school inventory. BuyBackProgram gave us a quote within a day, arranged pickup, and issued a cheque to the school board. Seamless."
  }
]

export function ReviewsSection() {
  return (
    <section id="reviews" className="bg-secondary py-24 px-8">
      <div className="max-w-[1100px] mx-auto">
        {/* Header */}
        <div className="text-center mb-12">
          <span className="inline-block text-amber text-sm font-semibold tracking-wide uppercase mb-3">
            What Sellers Say
          </span>
          <h2 className="font-[var(--font-clash)] text-navy text-3xl md:text-4xl font-semibold">
            500+ Happy Sellers Across the GTA
          </h2>
        </div>

        {/* Reviews Grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {reviews.map((review) => (
            <div
              key={review.name}
              className="bg-card border border-border rounded-xl p-7"
            >
              {/* Stars */}
              <div className="flex gap-1 mb-4">
                {[...Array(5)].map((_, i) => (
                  <Star key={i} className="w-4 h-4 fill-amber text-amber" />
                ))}
              </div>

              {/* Review Text */}
              <p className="text-grey-text text-sm leading-relaxed mb-6">
                {`"${review.text}"`}
              </p>

              {/* Author */}
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-navy flex items-center justify-center">
                  <span className="text-amber font-semibold text-sm">{review.initials}</span>
                </div>
                <div>
                  <p className="font-semibold text-navy text-sm">{review.name}</p>
                  <p className="text-grey-text text-xs">{review.location} · {review.context}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
