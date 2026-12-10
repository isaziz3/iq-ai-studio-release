FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production
ENV PORT=10000

COPY relay.mjs ./relay.mjs

EXPOSE 10000
USER node
CMD ["node", "relay.mjs"]
