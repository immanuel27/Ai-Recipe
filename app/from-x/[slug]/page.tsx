import type { Metadata } from "next"
import Link from "next/link"
import { notFound } from "next/navigation"

import { BackIcon, GoIcon, XBrandIcon } from "@/components/icons"
import { CopyButton } from "@/components/shared/copy-button"
import { CreatorAvatar } from "@/components/shared/creator-avatar"
import { InsetPanel } from "@/components/shared/inset-panel"
import { PageContainer } from "@/components/shell/page-container"
import { Card, CardContent } from "@/components/ui/card"
import { BRAND } from "@/lib/brand"
import { getXPost, promptSourceLabel } from "@/lib/from-x"

export async function generateMetadata(props: PageProps<"/from-x/[slug]">): Promise<Metadata> {
  const { slug } = await props.params
  const post = await getXPost(slug)
  return post
    ? { title: `${post.title} · From X`, description: `Prompt shared by @${post.authorHandle} on X.` }
    : { title: "From X" }
}

export default async function XPostPage(props: PageProps<"/from-x/[slug]">) {
  const { slug } = await props.params
  const post = await getXPost(slug)
  if (!post) notFound()

  const portrait = !!post.width && !!post.height && post.height > post.width
  const removeHref = `mailto:${BRAND.email}?subject=${encodeURIComponent("Remove my post")}&body=${encodeURIComponent(
    `Please remove https://airecipy.com/from-x/${post.slug} (I'm @${post.authorHandle} on X).`
  )}`

  return (
    <PageContainer className="max-w-6xl">
      <Link
        href="/from-x"
        className="mb-4 inline-flex items-center gap-1.5 rounded-sm text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        <BackIcon className="size-4" aria-hidden />
        From X
      </Link>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
        <div className="flex justify-center overflow-hidden rounded-xl bg-scrim">
          <video
            src={post.videoUrl}
            poster={post.posterUrl}
            controls
            playsInline
            preload="metadata"
            width={post.width ?? undefined}
            height={post.height ?? undefined}
            className={portrait ? "max-h-[80dvh] w-auto" : "h-auto w-full"}
            style={post.width && post.height ? { aspectRatio: `${post.width} / ${post.height}` } : undefined}
          />
        </div>

        <Card>
          <CardContent className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <h1 className="text-2xl font-bold tracking-tight">{post.title}</h1>
              <a
                href={`https://x.com/${post.authorHandle}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2.5 self-start rounded-full text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CreatorAvatar
                  creator={{ displayName: post.authorName, avatarUrl: post.authorAvatarUrl ?? undefined }}
                  className="size-9"
                />
                <span className="flex flex-col leading-tight">
                  <span className="font-medium">{post.authorName}</span>
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <XBrandIcon className="size-3.5 shrink-0" aria-hidden />@{post.authorHandle}
                  </span>
                </span>
              </a>
              {post.tools.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label="Made with">
                  {post.tools.map((tool) => (
                    <li key={tool} className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
                      {tool}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <InsetPanel className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <h2 className="label-caps">Prompt</h2>
                <CopyButton
                  guestLimited
                  text={post.prompt}
                  analytics={{
                    event: "x_prompt_copied",
                    properties: { slug: post.slug, handle: post.authorHandle, where: "from_x_page" },
                  }}
                />
              </div>
              <p className="max-h-96 overflow-y-auto text-sm leading-relaxed whitespace-pre-wrap">{post.prompt}</p>
            </InsetPanel>

            <p className="text-sm text-muted-foreground">
              Shared publicly by @{post.authorHandle} on X ({promptSourceLabel(post.promptSource)}). The video and
              prompt belong to them.
            </p>

            {/* A quiet link out: the prompt (and Copy) is what this page is for */}
            <a
              href={post.tweetUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 self-start rounded-sm text-sm font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              View post on X
              <GoIcon className="size-4" aria-hidden />
            </a>

            <a
              href={removeHref}
              className="self-start rounded-sm text-xs text-muted-foreground underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Is this yours? Ask us to remove it
            </a>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  )
}
