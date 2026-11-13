import type { Metadata } from "next"
import Link from "next/link"
import { BlogNav } from "@/components/blog-nav"
import { Footer } from "@/components/footer"

export const metadata: Metadata = {
  title: "Blog | BuyBackProgram",
  description: "Tips, guides, and news about selling your used devices for the best price in Toronto & GTA.",
}

interface Post {
  id: string
  title: string
  slug: string
  excerpt: string
  featured_image_url: string | null
  published_at: string
}

async function getPosts(): Promise<Post[]> {
  try {
    const res = await fetch("https://almash.ca/api/blogs?source=buybackprogram", {
      next: { revalidate: 3600 },
    })
    if (!res.ok) return []
    const data = await res.json()
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}

export default async function BlogPage() {
  const posts = await getPosts()

  return (
    <main>
      <BlogNav />
      <section className="bg-secondary min-h-screen pt-[68px]">
        <div className="max-w-[1100px] mx-auto px-8 py-16">
          <div className="mb-12">
            <span className="inline-block text-amber text-sm font-semibold tracking-wide uppercase mb-3">
              Blog
            </span>
            <h1 className="font-[var(--font-clash)] text-navy text-3xl md:text-4xl font-semibold">
              Tips, Guides & Industry News
            </h1>
          </div>

          {posts.length === 0 ? (
            <p className="text-grey-text">No posts yet. Check back soon.</p>
          ) : (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
              {posts.map((post) => (
                <Link key={post.id} href={`/blog/${post.slug}`} className="group">
                  <article className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm hover:shadow-md transition-shadow h-full flex flex-col">
                    {post.featured_image_url && (
                      <div className="aspect-[16/9] overflow-hidden flex-shrink-0">
                        <img
                          src={post.featured_image_url}
                          alt={post.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                    )}
                    <div className="p-6 flex flex-col flex-1">
                      <p className="text-grey-text text-xs mb-3">
                        {new Date(post.published_at).toLocaleDateString("en-CA", {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                        })}
                      </p>
                      <h2 className="font-[var(--font-clash)] text-navy font-semibold text-lg mb-2 group-hover:text-amber transition-colors">
                        {post.title}
                      </h2>
                      <p className="text-grey-text text-sm leading-relaxed line-clamp-3 flex-1">
                        {post.excerpt}
                      </p>
                      <span className="inline-block mt-4 text-amber text-sm font-semibold">
                        Read more →
                      </span>
                    </div>
                  </article>
                </Link>
              ))}
            </div>
          )}
        </div>
      </section>
      <Footer />
    </main>
  )
}
