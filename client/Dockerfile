# Use Node 18
FROM node:18-alpine

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy all source code
COPY . .

# Expose dev server port
EXPOSE 5173

# Start the development server
CMD ["npm", "run", "dev"]
