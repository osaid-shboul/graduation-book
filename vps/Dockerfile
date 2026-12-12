# Image for the graduation book. Build context is the project root (see docker-compose.yml).
# node:22 is required: the app uses the built-in node:sqlite (Node >= 22.13). The VPS host itself has Node 20,
# which is exactly why the app runs in a container with its own Node instead of touching the host.
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app

# Runtime dependencies: qrcode-generator, sharp (screen-sized photo copies) and esbuild (the build step below).
# "type": "module" lives in this file too.
COPY vps/docker-package.json package.json
RUN npm install --omit=dev --no-audit --no-fund

# Copy ONLY what the server needs. Secrets such as .dev.vars are never copied because they are not listed here.
COPY lib ./lib
COPY public ./public
COPY drizzle ./drizzle
COPY vps/*.mjs ./vps/

# One stylesheet and one script per page, version stamps on pictures and fonts, and compressed copies of every
# text file, so phones download far less and keep it cached (see vps/build.mjs). Only the copy inside the image changes.
RUN node vps/build.mjs /app/public

# /data is where the database and uploaded images live. It is mounted from the host so it survives the container.
RUN mkdir -p /data && chown -R node:node /data /app
USER node
EXPOSE 3000
CMD ["node", "--disable-warning=ExperimentalWarning", "vps/server.mjs"]
