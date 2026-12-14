FROM node:22-alpine
RUN apk add --no-cache ffmpeg ca-certificates
# yt-dlp (cortes a partir de links do YouTube): binário oficial; o servidor tenta se atualizar ao iniciar
ADD https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_musllinux /usr/local/bin/yt-dlp
RUN chmod 755 /usr/local/bin/yt-dlp
WORKDIR /app
COPY . .
ENV NODE_ENV=production
ENV FFMPEG_PATH=ffmpeg
EXPOSE 3000
CMD ["node", "server.js"]
