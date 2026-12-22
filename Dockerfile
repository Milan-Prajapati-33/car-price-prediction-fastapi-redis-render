# Lightweight official Python 3.12 image for smaller and faster container builds
FROM python:3.12-slim

# Prevent Python from writing .pyc files and ensure logs appear immediately
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

# Set the working folder inside the container
WORKDIR /app

# Copy and install dependencies first so Docker caches this layer across code edits
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy only the files needed to run the API (never copy data/cars.csv, .env, or myenv/)
COPY app/ ./app/
COPY training/ ./training/

# Document the default port FastAPI listens on
EXPOSE 8000

# Use Render's $PORT when deployed, falling back to 8000 locally
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
