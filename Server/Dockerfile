# The Momento API as a container (run on the AWS Lightsail server by deploy/docker-compose.yml).
# Build: docker build -t momento-server .   Run: docker run -p 8080:8080 --env-file .env momento-server
# One exact image (audit L8). The server moves to newer copies of the same version by itself, after trying them
# (deploy/image-update.sh passes the one to use); this is where it starts. README, "Node and Caddy updates"
ARG NODE_IMAGE=node:24-bookworm-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202
FROM ${NODE_IMAGE}

ENV NODE_ENV=production \
    PORT=8080

WORKDIR /app

# Dependencies first, so they're cached between builds when only the code changes
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY src ./src
COPY scripts ./scripts

# Photos go to S3 on AWS; this folder is only used if S3_BUCKET is left empty
# (deploy/docker-compose.yml makes everything else read-only: only this folder and /tmp can be written to)
RUN mkdir -p uploads && chown node:node uploads
USER node

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "src/server.js"]
