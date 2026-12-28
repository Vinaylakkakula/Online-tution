# Private course video

```
Teacher's browser ──parts──► R2 (private) ◄──download── worker (FFmpeg) ──360p/480p/720p + MP4──► R2
        │                                                    ▲
        └── /api/media/uploads ──► video_assets (queue) ─────┘
Student ──► /api/playback/<lesson> ──(access + device check)──► signed links, valid 1 to 6 hours
```

YouTube links and small files (up to 50 MB) still work without any of this.

## 1. R2 bucket

1. Cloudflare > R2 > create a bucket, e.g. `course-videos`. **Leave public access and the r2.dev address off.**
2. Create an API token with *Object Read & Write* for this bucket only. Fill in the four `R2_` variables.
3. Bucket > Settings > CORS policy:

```json
[{
  "AllowedOrigins": ["https://YOUR-SITE"],
  "AllowedMethods": ["GET", "HEAD", "PUT"],
  "AllowedHeaders": ["*"],
  "ExposeHeaders": ["ETag"],
  "MaxAgeSeconds": 3600
}]
```

Without `ExposeHeaders: ETag`, uploads cannot finish.

## 2. The worker

Any computer that stays on: an office PC, a mini PC or a small server. It never runs inside the website. It needs no open ports.

```bash
# with Docker, from the repository root
docker build -f worker/Dockerfile -t lms-video-worker .
docker run -d --restart unless-stopped --env-file worker.env lms-video-worker

# or directly, with Node 22.18+ and FFmpeg installed
node --env-file=worker.env worker/index.mjs
```

`worker.env` needs `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and the four `R2_` values. It holds powerful keys: keep the
file private and off shared computers. Free disk space should be about three times your largest video.

| Setting | Default | Meaning |
|---|---|---|
| `MAX_HEIGHT` | 720 | 1080 adds a sharper version for about twice the storage and time |
| `KEEP_ORIGINAL` | true | `false` deletes the upload once the versions are ready and saves storage |
| `X264_PRESET` | veryfast | `medium` gives better quality at the same size, and takes longer |

Several workers can run together; each video goes to one of them. If a worker stops, another picks the job up after 10 minutes.
A video fails for good after three attempts, or at once if the file is not a video. The reason shows on the lecture's badge.

## 3. What protects a video

- The bucket is private; links are signed, short-lived and made only after the database confirms access.
- A check every 30 seconds stops playback when the subscription ends or too many devices play at once.
- The student's e-mail drifts over the picture, and every viewing is logged.

This discourages sharing. **It cannot stop screen recording or a determined copy** during the hours a link is valid. Only paid DRM
goes further, and even DRM does not stop a camera pointed at a screen.

Not included yet: subtitle upload.
