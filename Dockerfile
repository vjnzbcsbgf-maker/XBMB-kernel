FROM --platform=$BUILDPLATFORM node:22-bookworm-slim AS kernel-build
WORKDIR /opt/xbmb
ARG BUILDARCH
RUN apt-get update && apt-get install -y --no-install-recommends gcc binutils make \
    && if [ "$BUILDARCH" != "arm64" ]; then apt-get install -y --no-install-recommends gcc-aarch64-linux-gnu binutils-aarch64-linux-gnu; fi \
    && rm -rf /var/lib/apt/lists/*
COPY kernel ./kernel
RUN mkdir -p /opt/xbmb/artifacts \
    && if [ "$BUILDARCH" = "arm64" ]; then make -C kernel OUT=/opt/xbmb/artifacts; \
       else make -C kernel CROSS_COMPILE=aarch64-linux-gnu- OUT=/opt/xbmb/artifacts; fi

FROM node:22-bookworm-slim
WORKDIR /opt/xbmb
ENV NODE_ENV=production PORT=8080
ARG TARGETARCH
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc binutils make qemu-system-arm \
    && if [ "$TARGETARCH" != "arm64" ]; then apt-get install -y --no-install-recommends gcc-aarch64-linux-gnu binutils-aarch64-linux-gnu; fi \
    && rm -rf /var/lib/apt/lists/*
COPY package.json server.mjs ./
COPY web ./web
COPY pkx ./pkx
COPY kernel ./kernel
COPY --from=kernel-build /opt/xbmb/artifacts/xbmb.elf ./artifacts/xbmb.elf
RUN mkdir -p /workspace && chown -R node:node /workspace
EXPOSE 8080
USER node
CMD ["node", "server.mjs"]
