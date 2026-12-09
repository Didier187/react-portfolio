# Build from the repo root (the server imports ../src/terminal):
#   docker build -f ssh/Dockerfile -t didier-ssh .
#   docker run -d -p 22:2222 -v didier-ssh-data:/data --restart unless-stopped didier-ssh
FROM node:24-alpine

WORKDIR /app
RUN echo '{"type":"module"}' > package.json
COPY ssh/package.json ssh/package-lock.json ./ssh/
RUN cd ssh && npm ci --omit=dev
COPY src/terminal ./src/terminal
COPY ssh/server.ts ./ssh/

# The host key lives on a volume so it survives redeploys (otherwise visitors see "host key changed").
RUN mkdir /data && chown node:node /data
ENV PORT=2222 HOST_KEY_PATH=/data/host_key NODE_ENV=production
USER node
WORKDIR /app/ssh
EXPOSE 2222
VOLUME /data
CMD ["node", "server.ts"]
