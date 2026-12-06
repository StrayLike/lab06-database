# Лабораторна робота №6. Робота з СУБД MongoDB та реалізація операцій

- **Студент:** Мартинюк Максим Віталійович
- **Група:** ІПЗ-31
- **База даних:** `library` (MongoDB 8.0, 3-вузловий Replica Set `rs0`)
- **Рівень виконання:** Рівень 3 (100 балів — «відмінно»)

## Структура проєкту

```text
lab_06/
├── README.md
├── .gitignore
├── docker-compose.yml                         # 3-вузловий Replica Set (mongo1, mongo2, mongo3)
├── scripts/
│   ├── 01_setup_and_seed.js                   # JSON Schema, 10+ документів у колекціях, 50k books_bench
│   ├── 02_crud_and_indexes.js                 # CRUD, складні запити, індекси (B-tree, 2dsphere, TTL), explain
│   ├── 03_aggregations_views_versioning.js    # Pipeline, $lookup, View, text-індекс, версіонування
│   └── backup_restore.sh                      # mongodump, mongoexport (JSON) та mongorestore
├── backups/                                   # Локальні резервні копії (ігноруються Git)
└── docs/
    ├── report.md                              # Повний звіт, порівняльний аналіз і контрольні запитання
    └── screenshots/                           # Папка для скріншотів
```

## Швидкий запуск

```bash
# 1. Підняти 3-вузловий Replica Set MongoDB 8.0 (або через docker compose up -d)
docker network create mongo_net
docker run -d --name library_mongo1 --network mongo_net -p 27017:27017 mongo:8.0 mongod --replSet rs0 --bind_ip_all
docker run -d --name library_mongo2 --network mongo_net -p 27018:27017 mongo:8.0 mongod --replSet rs0 --bind_ip_all
docker run -d --name library_mongo3 --network mongo_net -p 27019:27017 mongo:8.0 mongod --replSet rs0 --bind_ip_all

# 2. Ініціалізувати Replica Set rs0
docker exec library_mongo1 mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"library_mongo1:27017",priority:2},{_id:1,host:"library_mongo2:27017",priority:1},{_id:2,host:"library_mongo3:27017",priority:1}]})'

# 3. Виконати скрипти лабораторної роботи
docker exec -i library_mongo1 mongosh --quiet < scripts/01_setup_and_seed.js
docker cp scripts/02_crud_and_indexes.js library_mongo1:/tmp/ && docker exec library_mongo1 mongosh --quiet --file /tmp/02_crud_and_indexes.js
docker cp scripts/03_aggregations_views_versioning.js library_mongo1:/tmp/ && docker exec library_mongo1 mongosh --quiet --file /tmp/03_aggregations_views_versioning.js

# 4. Перевірити бекап та відновлення
./scripts/backup_restore.sh
```

Детальний звіт знаходиться у [`docs/report.md`](docs/report.md).
