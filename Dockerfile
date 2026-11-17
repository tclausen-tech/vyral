FROM node:22-alpine
RUN apk add --no-cache ffmpeg
WORKDIR /app
COPY . .
ENV NODE_ENV=production
ENV FFMPEG_PATH=ffmpeg
EXPOSE 3000
CMD ["node", "server.js"]
