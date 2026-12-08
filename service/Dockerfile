# Production image for the API. Build from the repository root:
#   docker build -f service/Dockerfile .
FROM python:3.12-slim AS engine
RUN apt-get update \
    && apt-get install -y --no-install-recommends g++ cmake make \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY engine ./engine
RUN cmake -S engine -B build -DCONDUIT_BUILD_PYTHON=ON -DCMAKE_BUILD_TYPE=Release \
        -Dpybind11_DIR=$(python -m pybind11 --cmakedir) \
    && cmake --build build --target conduit_core

FROM python:3.12-slim
WORKDIR /app
COPY service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY --from=engine /src/build/conduit_core*.so /opt/conduit/
COPY service/app ./app
COPY service/alembic ./alembic
COPY service/alembic.ini .
ENV PYTHONPATH=/opt/conduit \
    PYTHONUNBUFFERED=1
EXPOSE 8000
CMD ["uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]
