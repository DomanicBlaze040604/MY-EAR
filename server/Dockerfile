FROM python:3.12-slim
WORKDIR /srv
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY main.py prepare.py ./
COPY static static
RUN python prepare.py
USER 65534
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8090"]
