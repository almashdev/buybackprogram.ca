import Link from 'next/link'
import { Navigation } from '@/components/navigation'
import { Footer } from '@/components/footer'

export default function ShopSuccessPage() {
  return (
    <>
      <Navigation />
      <main className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-10 max-w-md w-full text-center">
          <div className="text-5xl mb-4">🎉</div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Order Confirmed!</h1>
          <p className="text-gray-500 mb-6">
            Thank you for your purchase. You'll receive a confirmation email shortly, and we'll notify you when your device ships.
          </p>
          <div className="space-y-2">
            <Link
              href="/shop"
              className="block w-full bg-gray-900 text-white py-3 rounded-xl text-sm font-medium hover:bg-gray-800"
            >
              Continue Shopping
            </Link>
            <Link href="/" className="block w-full text-sm text-gray-500 py-2 hover:text-gray-900">
              Back to Home
            </Link>
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
