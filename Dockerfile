# stage 1 - build
FROM --platform=$BUILDPLATFORM node:26.15.0-alpine AS build

ARG COMMIT_SHA

WORKDIR /usr/src/app

COPY package*.json ./
COPY backend/package.json backend/
COPY frontend/package.json frontend/

RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

COPY backend backend

RUN npm run test -w backend

COPY frontend frontend

RUN npm run build -w frontend

# stage 2 - target
FROM node:26.15.0-alpine AS target

WORKDIR /usr/src/app

COPY package*.json ./
COPY backend/package.json backend/

RUN npm ci --omit=dev --no-audit --no-fund -w backend && npm cache clear --force

COPY . .

COPY --from=BUILD /usr/src/app/frontend/build ./frontend/build

WORKDIR /usr/src/app/backend

USER node

CMD ["node", "src/index.ts"]
