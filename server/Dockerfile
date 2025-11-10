# Use Go 1.25 Alpine
FROM golang:1.25-alpine

# Instala as ferramentas C (gcc) necessárias para o driver go-sqlite3
RUN apk add --no-cache gcc musl-dev

# Set working directory
WORKDIR /app

# Copy go.mod and go.sum
COPY go.mod go.sum ./

# Download dependencies (que já conhece)
RUN go mod download

# Copy all source code (incluindo o main.go com o novo 'import')
COPY . .

# Arruma (tidy) as dependências
RUN go mod tidy

# Expose backend port
EXPOSE 8080

# MUDANÇA: Corre o 'tidy' no arranque para arranjar o go.sum local
# e SÓ DEPOIS corre o main.go
CMD ["sh", "-c", "go mod tidy && go run main.go"]