FROM --platform=$BUILDPLATFORM node:22-bookworm-slim
WORKDIR /opt/xbmb
ENV NODE_ENV=production PORT=8080
COPY package.json server.mjs ./
COPY web ./web
COPY pkx ./pkx
RUN mkdir -p /workspace && chown node:node /workspace
EXPOSE 8080
USER node
CMD ["node", "server.mjs"]
