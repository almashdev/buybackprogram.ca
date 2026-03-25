import type { Metadata } from "next"
import { notFound } from "next/navigation"
import Link from "next/link"
import { BlogNav } from "@/components/blog-nav"
import { Footer } from "@/components/footer"

interface Post {
  id: string
  title: string
  slug: string
  excerpt: string
  content_html: string
  featured_image_url: string | null
  og_image: string | null
  meta_description: string | null
  published_at: string
  post_url: string
}

async function getPost(slug: string): Promise<Post | null> {
  try {
    const res = await fetch(
      `https://almash.ca/api/blogs?source=buybackprogram&slug=${slug}`,
      { next: { revalidate: 3600 } }
    )
    if (!res.ok) return null
    const data = await res.json()
    // API may return a single object or an array
    return Array.isArray(data) ? (data[0] ?? null) : data
  } catch {
    return null
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const post = await getPost(slug)
  if (!post) return {}

  return {
    title: `${post.title} | BuyBackProgram Blog`,
    description: post.meta_description ?? post.excerpt,
    openGraph: {
      title: post.title,
      description: post.meta_description ?? post.excerpt,
      ...(post.og_image ? { images: [{ url: post.og_image }] } : {}),
      type: "article",
    },
    ...(post.og_image
      ? { twitter: { card: "summary_large_image", images: [post.og_image] } }
      : {}),
  }
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const post = await getPost(slug)
  if (!post) notFound()

  return (
    <main>
      <BlogNav />
      <div className="pt-[68px] bg-background">
        {/* Featured image */}
        {post.featured_image_url && (
          <div className="w-full max-h-[480px] overflow-hidden">
            <img
              src={post.featured_image_url}
              alt={post.title}
              className="w-full h-full object-cover"
            />
          </div>
        )}

        <div className="max-w-[740px] mx-auto px-8 py-16">
          {/* Back link */}
          <Link
            href="/blog"
            className="inline-flex items-center gap-1.5 text-amber text-sm font-semibold mb-8 hover:text-amber-light transition-colors"
          >
            ← Back to Blog
          </Link>

          {/* Post header */}
          <header className="mb-10">
            <p className="text-grey-text text-sm mb-4">
              {new Date(post.published_at).toLocaleDateString("en-CA", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
            <h1 className="font-[var(--font-clash)] text-navy text-3xl md:text-4xl font-semibold leading-tight mb-4">
              {post.title}
            </h1>
            {post.excerpt && (
              <p className="text-grey-text text-lg leading-relaxed">
                {post.excerpt}
              </p>
            )}
          </header>

          <hr className="border-border mb-10" />

          {/* Post body */}
          <div
            className="prose"
            dangerouslySetInnerHTML={{ __html: post.content_html }}
          />
        </div>
      </div>
      <Footer />
    </main>
  )
}
