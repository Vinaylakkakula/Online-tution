# Build from the repository root:  docker build -f worker/Dockerfile -t lms-video-worker .
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY src/lib/storage/sigv4.ts src/lib/storage/sigv4.ts
COPY worker/index.mjs worker/index.mjs
USER node
CMD ["node", "worker/index.mjs"]
