// Add "From X" posts (team-only, run locally):
//   node --env-file=.env.local scripts/add-x-posts.mjs <posts.json>
//
// posts.json: [{ "id": "<tweet id>", "title": "…", "prompt": "…", "promptSource": "post|replies|separate_post",
//               "tools": ["Kling 4.5"], "kind": "video|motion" }]
//
// For each post: reads the public embed data X serves for embedded posts (author, video), saves
// the video (≤720p, re-encoded with ffmpeg if large) and poster to Storage `media/from-x/<id>/`,
// and inserts an `x_posts` row with credit + link. Skips posts already added.
// `--avatars` instead fills in missing creator profile pictures on posts already added.
import { execFileSync } from "node:child_process"
import { randomBytes } from "node:crypto"
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { createClient } from "@supabase/supabase-js"

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) throw new Error("Needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (run with --env-file=.env.local)")
const db = createClient(url, key, { auth: { persistSession: false } })

const MAX_BYTES = 6 * 1024 * 1024
const work = mkdtempSync(join(tmpdir(), "from-x-"))

async function embedData(id) {
  const res = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en&token=4`, {
    headers: { "User-Agent": "Mozilla/5.0" },
  })
  if (!res.ok) throw new Error(`X embed data ${res.status}`)
  return res.json()
}

async function download(src, file) {
  const res = await fetch(src, { headers: { "User-Agent": "Mozilla/5.0" } })
  if (!res.ok) throw new Error(`Download ${res.status}: ${src}`)
  writeFileSync(file, Buffer.from(await res.arrayBuffer()))
}

async function upload(path, file, contentType) {
  const { error } = await db.storage.from("media").upload(path, readFileSync(file), { contentType, upsert: false })
  if (error) throw error
  return db.storage.from("media").getPublicUrl(path).data.publicUrl
}

function slugFor(handle, id) {
  return `${handle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${id.slice(-6)}`
}

/** The creator's X profile picture (400px), copied to our Storage */
async function saveAvatar(d, id) {
  const src = d.user?.profile_image_url_https?.replace("_normal.", "_400x400.")
  if (!src) return null
  const file = join(work, `${id}-avatar.jpg`)
  await download(src, file)
  return upload(`from-x/${id}/avatar-${randomBytes(4).toString("hex")}.jpg`, file, "image/jpeg")
}

if (process.argv[2] === "--avatars") {
  const { data: rows, error } = await db.from("x_posts").select("tweet_id, slug").is("author_avatar_url", null)
  if (error) throw error
  for (const row of rows) {
    try {
      const avatar = await saveAvatar(await embedData(row.tweet_id), row.tweet_id)
      if (avatar) await db.from("x_posts").update({ author_avatar_url: avatar }).eq("tweet_id", row.tweet_id)
      console.log(`avatar ${row.slug}: ${avatar ? "saved" : "none"}`)
    } catch (e) {
      console.error(`FAILED avatar ${row.slug}: ${e.message ?? e}`)
    }
  }
  process.exit(0)
}

const posts = JSON.parse(readFileSync(process.argv[2], "utf8"))
for (const post of posts) {
  try {
    const { data: existing } = await db.from("x_posts").select("slug").eq("tweet_id", post.id).maybeSingle()
    if (existing) {
      console.log(`skip ${post.id}: already added as ${existing.slug}`)
      continue
    }
    const d = await embedData(post.id)
    const handle = d.user.screen_name
    const media = (d.mediaDetails ?? []).find((m) => m.type === "video" || m.type === "animated_gif")
    if (!media) throw new Error("no video on this post")

    // Best MP4 whose short side is at most 720px
    const mp4s = (media.video_info?.variants ?? [])
      .filter((v) => v.content_type === "video/mp4")
      .map((v) => {
        const m = v.url.match(/\/(\d+)x(\d+)\//)
        return { ...v, w: m ? +m[1] : 0, h: m ? +m[2] : 0 }
      })
      .sort((a, b) => (b.bitrate ?? 0) - (a.bitrate ?? 0))
    const pick = mp4s.find((v) => Math.min(v.w, v.h) <= 720) ?? mp4s.at(-1)
    if (!pick) throw new Error("no MP4 variant")

    const raw = join(work, `${post.id}.mp4`)
    await download(pick.url, raw)
    let file = raw
    if (statSync(raw).size > MAX_BYTES) {
      file = join(work, `${post.id}-small.mp4`)
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", raw, "-c:v", "libx264", "-preset", "medium", "-crf", "28",
        "-vf", "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)'", "-c:a", "aac", "-b:a", "96k",
        "-movflags", "+faststart", file])
    }
    const size = statSync(file).size
    const dims = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
      "-of", "csv=p=0", file]).toString().trim().split(",").map(Number)

    const poster = join(work, `${post.id}.jpg`)
    await download(media.media_url_https, poster)

    const tag = randomBytes(4).toString("hex")
    const base = `from-x/${post.id}`
    const videoUrl = await upload(`${base}/video-${tag}.mp4`, file, "video/mp4")
    const posterUrl = await upload(`${base}/poster-${tag}.jpg`, poster, "image/jpeg")
    const avatarUrl = await saveAvatar(d, post.id).catch(() => null)

    const row = {
      slug: slugFor(handle, post.id),
      tweet_id: post.id,
      tweet_url: `https://x.com/${handle}/status/${post.id}`,
      author_handle: handle,
      author_name: d.user.name,
      author_avatar_url: avatarUrl,
      title: post.title,
      prompt: post.prompt.trim(),
      prompt_source: post.promptSource ?? "post",
      tools: post.tools ?? [],
      kind: post.kind ?? "video",
      video_url: videoUrl,
      poster_url: posterUrl,
      width: dims[0] || null,
      height: dims[1] || null,
      duration_ms: media.video_info?.duration_millis ?? null,
      posted_at: d.created_at ?? null,
    }
    const { error } = await db.from("x_posts").insert(row)
    if (error) throw error
    console.log(`added ${row.slug} (@${handle}, ${dims.join("x")}, ${(size / 1e6).toFixed(1)} MB)`)
  } catch (error) {
    console.error(`FAILED ${post.id}: ${error.message ?? error}`)
  }
}
