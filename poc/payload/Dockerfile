# Portable SourceZio pilot image; build-time variables are non-secret placeholders.
# Keep the Payload migration and bootstrap tooling available for one-off jobs.
FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund
COPY --chown=node:node . .
RUN PAYLOAD_SECRET=sourcezio-build-only-not-a-real-secret \
    DATABASE_URL=postgres://placeholder:placeholder@127.0.0.1:5432/sourcezio \
    npm run build && chown -R node:node /app/.next
USER node
ENV NODE_ENV=production PORT=3000 SOURCEZIO_ENABLE_RSS_FETCH=false
EXPOSE 3000
CMD ["npm","run","start","--","--hostname","0.0.0.0","--port","3000"]
