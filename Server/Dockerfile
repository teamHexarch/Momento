# The Momento API as a container (run on the AWS Lightsail server by deploy/docker-compose.yml).
# Build: docker build -t momento-server .   Run: docker run -p 8080:8080 --env-file .env momento-server
# Pinned to one exact image (audit L8), so it can't change without a commit. That also means Node's security updates only
# arrive when this line is changed: README, "Updating the pinned images"
FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e

ENV NODE_ENV=production \
    PORT=8080

WORKDIR /app

# Dependencies first, so they're cached between builds when only the code changes
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY src ./src
COPY scripts ./scripts

# Photos go to S3 on AWS; this folder is only used if S3_BUCKET is left empty
RUN mkdir -p uploads && chown node:node uploads
USER node

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "src/server.js"]
