# Stage: use official Node.js image as our base
FROM node:20-alpine

# Set working directory inside the container
WORKDIR /app

# Copy package files first (for caching — see explanation below)
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy the rest of the source code
COPY . .

# Expose the port our Express server listens on
EXPOSE 5000

# Command to run when the container starts
CMD ["node", "src/server.js"]