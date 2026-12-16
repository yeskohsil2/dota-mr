FROM node:24-bookworm-slim
WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && apt-get clean
RUN --mount=type=bind,target=/src --mount=type=secret,id=ca,target=/tmp/ca.crt \
    if [ -f /tmp/ca.crt ]; then export NODE_EXTRA_CA_CERTS=/tmp/ca.crt; fi && \
    cp -R /src/apps /src/packages /src/package*.json /src/tsconfig.json . && \
    npm ci --no-audit --no-fund --fetch-retries=1 && \
    npm run gen && npm run build && chmod -R a+rX apps packages package*.json tsconfig.json && npm cache clean --force
USER node
EXPOSE 3000
CMD ["npm","run","api"]
