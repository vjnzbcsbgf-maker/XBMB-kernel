FROM --platform=$BUILDPLATFORM node:22-bookworm-slim
WORKDIR /opt/xbmb
ENV NODE_ENV=production PORT=8080
ARG BUILDARCH
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc binutils make qemu-system-arm \
    && if [ "$BUILDARCH" != "arm64" ]; then apt-get install -y --no-install-recommends gcc-aarch64-linux-gnu binutils-aarch64-linux-gnu; fi \
    && rm -rf /var/lib/apt/lists/*
COPY package.json server.mjs ./
COPY web ./web
COPY pkx ./pkx
COPY kernel ./kernel
RUN mkdir -p /workspace && chown -R node:node /workspace
EXPOSE 8080
USER node
CMD ["node", "server.mjs"]
