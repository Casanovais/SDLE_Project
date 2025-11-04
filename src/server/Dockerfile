# server/Dockerfile
FROM golang:1.25-alpine AS build

WORKDIR /app

# Copy go.mod and go.sum first (for caching)
COPY go.mod go.sum ./
RUN go mod download

# Copy source code
COPY . .

# Build the Go binary
RUN go build -o /server main.go

# ---- Runtime stage ----
FROM alpine:3.20
WORKDIR /app
COPY --from=build /server /app/server

EXPOSE 8080
CMD ["/app/server"]
