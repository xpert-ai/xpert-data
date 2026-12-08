# Local evaluation only: the platform's Local Browser Runtime is development-only.
ARG API_IMAGE
FROM ${API_IMAGE}
USER root
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/xpert/playwright
WORKDIR /srv/xpert/packages/sandbox-runtime/images/browser
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
    && node node_modules/playwright-core/cli.js install --with-deps chromium \
    && apt-get update \
    && apt-get install -y --no-install-recommends fonts-noto-cjk fonts-noto-color-emoji \
    && rm -rf /var/lib/apt/lists/* \
    && npm cache clean --force
COPY runtime/ ./runtime/
RUN chmod -R a+rX /opt/xpert/playwright /srv/xpert/packages/sandbox-runtime
LABEL org.openxpertdata.browser-runtime="1.3.2"
USER node
WORKDIR /srv/xpert
RUN node -e "const fs=require('node:fs'),p='packages/';const expected=JSON.parse(fs.readFileSync(p+'server-ai/src/sandbox/sandbox-job/runtime-definitions/browser-playwright-1.61-v1.json')).expectedManifest;const actual=JSON.parse(fs.readFileSync(p+'sandbox-runtime/images/browser/runtime/manifest.json'));for(const [k,v] of Object.entries(expected))if(actual[k]!==v)throw Error('Browser Runtime contract mismatch: '+k)"
RUN timeout 60s node packages/sandbox-runtime/images/browser/runtime/runner-host.mjs --browser-smoke
