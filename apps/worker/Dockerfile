FROM python:3.12-slim

WORKDIR /app
COPY runner.py /app/runner.py
RUN chmod 644 /app/runner.py

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

RUN useradd -u 1000 -m bot
USER 1000:1000

ENTRYPOINT ["python", "-I", "-B", "/app/runner.py"]
