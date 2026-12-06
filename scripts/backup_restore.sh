#!/usr/bin/env bash
# ============================================================================
# Скрипт автоматизованого резервного копіювання (mongodump), експорту (mongoexport)
# та тестового відновлення (mongorestore) — Лабораторна робота №6 (Рівень 3)
# ============================================================================
set -euo pipefail

CONTAINER="${MONGO_CONTAINER:-library_mongo1}"
DB_NAME="${MONGO_DB:-library}"
RESTORE_DB="${MONGO_RESTORE_DB:-library_restore_test}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKUP_DIR="${SCRIPT_DIR}/../backups"
DATE_TAG="$(date '+%Y%m%d_%H%M%S')"
DUMP_SUBDIR="/tmp/mongo_backup_${DATE_TAG}"

mkdir -p "${BACKUP_DIR}"

echo "=== 1. Створення бінарної резервної копії БД '${DB_NAME}' (mongodump) ==="
docker exec "${CONTAINER}" mongodump --db "${DB_NAME}" --out "${DUMP_SUBDIR}"
docker cp "${CONTAINER}:${DUMP_SUBDIR}" "${BACKUP_DIR}/dump_${DATE_TAG}"
ls -lh "${BACKUP_DIR}/dump_${DATE_TAG}/${DB_NAME}"

echo "=== 2. Експорт колекції 'books' у формат JSON (mongoexport) ==="
docker exec "${CONTAINER}" mongoexport --db "${DB_NAME}" --collection books --out "/tmp/books_${DATE_TAG}.json" --jsonArray --pretty
docker cp "${CONTAINER}:/tmp/books_${DATE_TAG}.json" "${BACKUP_DIR}/books_${DATE_TAG}.json"
ls -lh "${BACKUP_DIR}/books_${DATE_TAG}.json"

echo "=== 3. Тестове відновлення у '${RESTORE_DB}' (mongorestore) ==="
docker exec "${CONTAINER}" mongosh --quiet --eval "db.getSiblingDB('${RESTORE_DB}').dropDatabase();"
docker exec "${CONTAINER}" mongorestore --nsFrom="${DB_NAME}.*" --nsTo="${RESTORE_DB}.*" "${DUMP_SUBDIR}"

echo "=== 4. Перевірка відновлених колекцій у '${RESTORE_DB}' ==="
docker exec "${CONTAINER}" mongosh --quiet --eval "
const rdb = db.getSiblingDB('${RESTORE_DB}');
printjson({
  authors: rdb.authors.countDocuments(),
  books: rdb.books.countDocuments(),
  users: rdb.users.countDocuments(),
  branches: rdb.branches.countDocuments(),
  book_versions: rdb.book_versions.countDocuments(),
  books_bench: rdb.books_bench.countDocuments()
});"

echo "=== Резервне копіювання та відновлення MongoDB успішно завершено! ==="
