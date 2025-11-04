# Use Go 1.25 Alpine (com o caminho completo do registry para o podman)
FROM docker.io/golang:1.25-alpine

# Set working directory
WORKDIR /app

# Copy go.mod and go.sum
COPY go.mod go.sum ./

# Download dependencies
RUN go mod download

# Copy all source code
COPY . .

# Expose backend port
EXPOSE 8080

# Build and run
RUN go build -o server .
CMD ["./server"]
