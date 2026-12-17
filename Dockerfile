FROM node:24-bookworm-slim
WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates curl python3-venv python3-pil && apt-get clean
RUN python3 -m venv --system-site-packages /opt/gifts && /opt/gifts/bin/pip install --no-cache-dir rlottie-python==1.3.8
ENV PATH="/opt/gifts/bin:$PATH"
COPY --chmod=644 package*.json ./
RUN --mount=type=cache,target=/root/.npm --mount=type=secret,id=ca,target=/tmp/ca.crt \
    if [ -f /tmp/ca.crt ]; then export NODE_EXTRA_CA_CERTS=/tmp/ca.crt; fi && \
    npm ci --no-audit --no-fund --prefer-offline --fetch-retries=1
COPY apps/api/prisma/schema.prisma apps/api/prisma/schema.prisma
RUN --mount=type=secret,id=ca,target=/tmp/ca.crt if [ -f /tmp/ca.crt ]; then export NODE_EXTRA_CA_CERTS=/tmp/ca.crt; fi && npm run gen
RUN --mount=type=bind,target=/src \
    cp -R /src/apps /src/packages /src/tsconfig.json . && \
    DM_LEAN=1 npm run build && cp -al apps/web/public/. apps/web/dist/ && \
    chmod -R a+rX apps packages package*.json tsconfig.json
RUN mkdir -p /srv/.tgs /srv/.webp && chown node:node /srv/.tgs /srv/.webp
USER node
EXPOSE 3000
CMD ["npm","run","api"]
