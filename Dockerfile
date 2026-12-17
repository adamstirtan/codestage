FROM node:22-alpine
WORKDIR /app
COPY index.html styles.css app.js server.mjs ./
ENV PORT=8797
EXPOSE 8797
CMD ["node", "server.mjs"]
