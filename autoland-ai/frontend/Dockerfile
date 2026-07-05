# frontend/Dockerfile
FROM node:18-alpine

ENV PORT=3000
ENV NODE_ENV=development

WORKDIR /app

# Install dependencies based on preferred package manager
COPY package.json package-lock.json* ./
RUN npm install

# Copy application files
COPY . .

EXPOSE 3000

CMD ["npm", "run", "dev"]
