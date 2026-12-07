FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt ./
RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/*
RUN pip install -r requirements.txt

COPY webapp ./webapp

WORKDIR /app/webapp

EXPOSE 8000

CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]
