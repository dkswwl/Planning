#!/bin/bash
# 데이터 폴더를 iCloud Drive로 옮겨 맥북과 데스크톱이 같은 기록을 쓰게 한다. (Mac 전용, 컴퓨터마다 한 번)
set -e
cd "$(dirname "$0")/.."

ICLOUD="$HOME/Library/Mobile Documents/com~apple~CloudDocs"
if [ ! -d "$ICLOUD" ]; then
  echo "iCloud Drive가 꺼져 있습니다. 시스템 설정 → Apple 계정 → iCloud → iCloud Drive 를 켠 뒤 다시 실행하세요."
  exit 1
fi
DIR="$ICLOUD/Planning-data"
mkdir -p "$DIR"
brctl download "$DIR" >/dev/null 2>&1 || true

if [ -f "$DIR/db.json" ] || [ -f "$DIR/.db.json.icloud" ]; then
  echo "✓ iCloud에 기존 기록이 있습니다. 이 컴퓨터도 그 기록을 씁니다."
elif [ -f data/db.json ]; then
  echo "✓ 이 컴퓨터의 기록(data/db.json)을 다음 실행 때 iCloud로 옮깁니다."
else
  echo "iCloud에 아직 기록이 없고, 이 컴퓨터에도 기록이 없습니다."
  echo "다른 컴퓨터에서 이미 쓰고 있다면, Finder → iCloud Drive → Planning-data 안에 db.json 이 보일 때까지 기다린 뒤 다시 실행하세요."
  read -r -p "처음 시작하는 것이 맞으면 y 를 입력하세요: " ans
  [ "$ans" = "y" ] || { echo "중단했습니다."; exit 1; }
fi

touch .env.local
grep -v '^DATA_DIR=' .env.local > .env.local.tmp || true
echo "DATA_DIR=\"$DIR\"" >> .env.local.tmp
mv .env.local.tmp .env.local

echo "✓ 데이터 폴더: $DIR"
echo "앱이 켜져 있으면 Ctrl+C 로 끄고 다시 켜세요:  npm start"
