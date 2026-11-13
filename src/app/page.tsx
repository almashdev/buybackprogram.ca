import { Navigation } from "@/components/navigation"
import { HeroSection } from "@/components/sections/hero"
import { EstimatorSection } from "@/components/sections/estimator"
import { HowItWorksSection } from "@/components/sections/how-it-works"
import { LeadFormSection } from "@/components/sections/lead-form"
import { BusinessSalesSection } from "@/components/sections/business-sales"
import { WhyUsSection } from "@/components/sections/why-us"
import { ReviewsSection } from "@/components/sections/reviews"
import { FAQSection } from "@/components/sections/faq"
import { CTABanner } from "@/components/sections/cta-banner"
import { ContactSection } from "@/components/sections/contact"
import { Footer } from "@/components/footer"

export default function Home() {
  return (
    <main>
      <Navigation />
      <HeroSection />
      <EstimatorSection />
      <HowItWorksSection />
      <LeadFormSection />
      <BusinessSalesSection />
      <WhyUsSection />
      <ReviewsSection />
      <FAQSection />
      <CTABanner />
      <ContactSection />
      <Footer />
    </main>
  )
}
