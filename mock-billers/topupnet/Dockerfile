FROM node:22-alpine
WORKDIR /app
COPY server.js ./server.js
ENV PORT=4103
EXPOSE 4103
HEALTHCHECK --interval=5s --timeout=3s --start-period=3s --retries=10 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
