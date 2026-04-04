FROM node:20-alpine

WORKDIR /app

COPY . .

RUN if [ -f /app/backend/package-lock.json ]; then \
			npm ci --omit=dev --prefix /app/backend; \
		elif [ -f /app/backend/package.json ]; then \
			npm install --omit=dev --prefix /app/backend; \
		elif [ -f /app/package-lock.json ]; then \
			npm ci --omit=dev; \
		else \
			npm install --omit=dev; \
		fi

ENV NODE_ENV=production
ENV PORT=5000
EXPOSE 5000

CMD ["sh", "-c", "if [ -f /app/backend/package.json ]; then npm run start --prefix /app/backend; else npm run start; fi"]
