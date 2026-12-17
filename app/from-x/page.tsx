import type { Metadata } from "next"

import { XPostCard } from "@/components/from-x/x-post-card"
import { XBrandIcon } from "@/components/icons"
import { EmptyState } from "@/components/shared/empty-state"
import { PageContainer, PageHeader } from "@/components/shell/page-container"
import { BRAND } from "@/lib/brand"
import { getXPosts } from "@/lib/from-x"

// New finds show up within a minute without a redeploy
export const revalidate = 60

export const metadata: Metadata = {
  title: "From X",
  description: "AI videos and motion graphics from X, with the prompt the creator shared. Copy it and make your own.",
}

export default async function FromXPage() {
  const posts = await getXPosts()

  return (
    <PageContainer>
      <PageHeader
        title="From X"
        description="AI videos and motion graphics whose creators shared the prompt on X. Copy it, make your own, and follow them."
      />
      {posts.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {posts.map((post, i) => (
            <li key={post.slug}>
              <XPostCard post={post} priority={i < 3} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={XBrandIcon}
          title="Nothing here yet"
          description="New finds from X are on the way."
          action={{ label: "Explore recipes", href: "/explore" }}
        />
      )}
      <p className="mt-10 text-sm text-muted-foreground">
        Videos and prompts belong to their creators, linked on each post. Yours and want it removed?{" "}
        <a
          href={`mailto:${BRAND.email}?subject=${encodeURIComponent("Remove my post")}`}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Email us
        </a>
        .
      </p>
    </PageContainer>
  )
}
