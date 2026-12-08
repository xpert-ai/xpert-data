# Reuse the selected API's compiled code and exact production lock. Reinstall
# native dependencies for the Docker host architecture; never emulate Chromium.
ARG API_IMAGE
ARG SOURCE_PLATFORM=linux/amd64
ARG NODE_IMAGE=node:20.20.2-bookworm-slim@sha256:3d0f05455dea2c82e2f76e7e2543964c30f6b7d673fc1a83286736d44fe4c41c
FROM --platform=${SOURCE_PLATFORM} ${API_IMAGE} AS source
USER root
RUN find /srv/xpert -type d -name node_modules -prune -exec rm -rf '{}' +

FROM ${NODE_IMAGE}
ENV NODE_ENV=production NODE_OPTIONS=--max-old-space-size=4096 CI=true \
    HOST=0.0.0.0 PORT=3000 DB_TYPE=sqlite
USER root
RUN apt-get update && apt-get install -y --no-install-recommends \
    sudo build-essential git ca-certificates python3 python3-pip \
    && rm -rf /var/lib/apt/lists/* \
    && usermod -aG sudo node \
    && echo 'node ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/node \
    && python3 -m pip install uv==0.13.7 --break-system-packages \
    && npm install -g pm2@7.1.2 \
    && corepack enable && corepack prepare pnpm@10.24.0 --activate
WORKDIR /srv/xpert
COPY --chown=node:node --from=source /srv/xpert/ ./
# Compose's database/Redis health dependencies already gate startup. The old
# static wait executable belongs to the source image's architecture.
RUN sed -i '/^\.\/wait$/d' entrypoint.compose.sh && chown node:node /srv/xpert
USER node
RUN --mount=type=cache,target=/home/node/.local/share/pnpm/store,uid=1000,gid=1000 \
    pnpm install --prod --frozen-lockfile \
    && node check-native-modules.cjs ./quickjs-worker.js \
    && node main.js --command schema-check
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=15s --start-period=60s --retries=3 CMD ["node", "healthcheck.cjs"]
ENTRYPOINT ["sh", "./entrypoint.compose.sh"]
CMD ["node", "main.js"]
