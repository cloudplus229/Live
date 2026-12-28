#!/bin/sh
# สร้าง .env สำหรับเซิร์ฟเวอร์จริง: sh deploy/setup.sh live.example.com 203.0.113.10
set -eu
cd "$(dirname "$0")/.."
if [ $# -ne 2 ]; then
  echo "วิธีใช้: sh deploy/setup.sh <โดเมน> <IP สาธารณะของเซิร์ฟเวอร์>" >&2
  exit 1
fi
if [ -e .env ]; then
  echo "มี .env อยู่แล้ว ไม่เขียนทับ เพราะรหัสฐานข้อมูลเดิมจะหาย" >&2
  exit 1
fi
umask 077
random() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }
cat > .env <<EOF
COMPOSE_PROFILES=lb,web,media,db
DOMAIN=$1
PUBLIC_IP=$2
POSTGRES_PASSWORD=$(random)
MEDIA_SECRET=$(random)
EOF
echo "สร้าง .env แล้ว ขั้นต่อไป: docker compose up -d --build"
