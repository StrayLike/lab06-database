# Звіт з лабораторної роботи №6. Робота з СУБД MongoDB та реалізація операцій

## Загальна інформація

- **ПІБ студента:** Мартинюк Максим Віталійович
- **Група:** ІПЗ-31
- **База даних:** `library` (Документна БД бібліотеки)
- **СУБД:** MongoDB 8.0 (`mongo:8.0` у Docker, 3-вузловий Replica Set `rs0`)
- **Рівень виконання:** Рівень 3 (100 балів — оцінка «відмінно»)

---

## 1. Налаштування середовища та реплікації (`docker-compose.yml`)

Для розгортання MongoDB 8.0 використано Docker-контейнери з увімкненим набором реплік (**Replica Set `rs0`**) із трьох вузлів у спільній мережі `mongo_net`:
- `library_mongo1:27017` (`PRIMARY`, `priority: 2`)
- `library_mongo2:27017` (`SECONDARY`, `priority: 1`)
- `library_mongo3:27017` (`SECONDARY`, `priority: 1`)

```javascript
rs.status().members.map(m => ({ name: m.name, stateStr: m.stateStr, health: m.health }))
// [
//   { name: 'library_mongo1:27017', stateStr: 'PRIMARY', health: 1 },
//   { name: 'library_mongo2:27017', stateStr: 'SECONDARY', health: 1 },
//   { name: 'library_mongo3:27017', stateStr: 'SECONDARY', health: 1 }
// ]
```

**Перевірка реплікації на вузлі `SECONDARY` (`library_mongo2`):**
```javascript
db.getMongo().setReadPref("secondaryPreferred");
const sdb = db.getSiblingDB("library");
// { node: 'library_mongo2 (SECONDARY)', books: 10, authors: 10, book_versions: 2, books_bench: 50000 }
```

![Скріншот 1. Docker-контейнери, статус Replica Set rs0 та перевірка читання з SECONDARY](screenshots/screen01.png)

---

## 2. Структура БД, JSON Schema валідація та наповнення (`scripts/01_setup_and_seed.js`)

У базі `library` створено основні колекції:
- `authors` (10 документів з вкладеними масивами `genres` та `awards`);
- `books` (10 документів з вкладеними об'єктами `publisher`, масивами `genres` та `ratings`, зі строгим `$jsonSchema` валідатором);
- `users` (10 початкових документів з вкладеним `address` та масивом `borrowed_books`; після видалення тестового `old_user` у Кроці 5 — 9 документів);
- `branches` (5 філій бібліотеки з GeoJSON-координатами `Point` для `2dsphere`);
- `sessions` (колекція з `TTL`-індексом);
- `book_versions` (архів попередніх версій документів `books`);
- `books_bench` (50 000 документів для бенчмарку `explain("executionStats")`).

### Валідація схеми `$jsonSchema`

```javascript
db.createCollection("books", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["title", "author", "publication_year", "available"],
      properties: {
        title: { bsonType: "string", minLength: 1, maxLength: 200 },
        author: { bsonType: "string", minLength: 1 },
        publication_year: { bsonType: "int", minimum: 1000, maximum: 2100 },
        pages: { bsonType: "int", minimum: 1, maximum: 10000 },
        isbn: { bsonType: "string", pattern: "^978-\\d{1,5}-\\d{1,7}-\\d{1,7}-\\d{1}$" },
        genres: { bsonType: "array", items: { bsonType: "string" } },
        available: { bsonType: "bool" },
        version: { bsonType: "int", minimum: 1 }
      }
    }
  },
  validationLevel: "strict"
});
```

**Тест відхилення некоректного документа (`publication_year: 3000`):**
```text
ОЧІКУВАНА ПОМИЛКА ВАЛІДАЦІЇ: Document failed validation
```

![Скріншот 2. Колекції БД library, кількість документів та тест JSON Schema валідації](screenshots/screen02.png)

---

## 3. CRUD-операції, складні запити та індекси (`scripts/02_crud_and_indexes.js`)

### 3.1. Складні запити (`$and`, `$or`, `$gte`/`$lte`, `$in`, `$regex`)

```javascript
// Запит із $and, $gte/$lte, $in та $regex
db.books.find({
  $and: [
    { publication_year: { $gte: 1840, $lte: 1980 } },
    { genres: { $in: ["поезія", "роман"] } },
    { title: { $regex: /а/i } }
  ]
}, { title: 1, author: 1, publication_year: 1, _id: 0 }).toArray();

// Запит із $or
db.books.find({
  $or: [
    { author: "Тарас Шевченко" },
    { genres: "феєрія" }
  ]
}, { title: 1, author: 1, _id: 0 }).toArray();
```

![Скріншот 3. Складний запит із логічними та регулярними операторами ($and, $in, $regex)](screenshots/screen03.png)

### 3.2. Операції оновлення та видалення

```javascript
// Оновлення полів ($set, $push у масив, $inc лічильника)
db.books.updateOne({ title: "Кобзар" }, { $set: { available: false } });
db.books.updateOne(
  { title: "Лісова пісня" },
  { $push: { ratings: { user: "maksym_martyniuk", score: 5, date: new Date() } } }
);
db.books.updateOne({ title: "Тіні забутих предків" }, { $inc: { borrowed_count: 1 } });

// Додавання та видалення за умовою (insertMany + deleteMany, deleteOne)
db.books.insertMany([
  { title: "Тимчасова книга 1", author: "Тест", publication_year: Int32(2020), available: false, temp: true },
  { title: "Тимчасова книга 2", author: "Тест", publication_year: Int32(2021), available: false, temp: true }
]);
db.books.deleteMany({ temp: true, available: false }); // deletedCount: 2
db.users.deleteOne({ status: "suspended", username: "old_user" }); // deletedCount: 1
```

### 3.3. Створені індекси та порівняння продуктивності (`explain("executionStats")`)

Створено індекси:
- `db.books.createIndex({ title: 1 })` (простий);
- `db.books.createIndex({ author: 1, publication_year: -1 })` (складений);
- `db.books.createIndex({ isbn: 1 }, { unique: true })` (унікальний);
- `db.branches.createIndex({ location: "2dsphere" })` (геопросторовий);
- `db.sessions.createIndex({ created_at: 1 }, { expireAfterSeconds: 3600 })` (`TTL`-індекс).

**Порівняння продуктивності на 50 000 документах (`books_bench`) для запиту `{ author: "Іван Франко", publication_year: { $gte: 2010 } }` з сортуванням (створено складений індекс `{ author: 1, publication_year: -1 }`):**

| Метрика | ДО індексу (`COLLSCAN`) | ПІСЛЯ індексу (`IXSCAN` за `{ author: 1, publication_year: -1 }`) | Покращення |
| :--- | ---: | ---: | :--- |
| Стадія плану | `COLLSCAN` | `IXSCAN` | Повне усунення сканування колекції |
| `executionTimeMillis` | **43 мс** | **5 мс** | **88.4% (×8.6 швидше)** |
| `totalDocsExamined` | 50 000 | 1 188 | **−97.6% прочитаних документів** |
| `nReturned` | 1 188 | 1 188 | Ідентичний результат |

![Скріншот 4. Порівняння explain("executionStats") ДО (COLLSCAN) та ПІСЛЯ (IXSCAN) індексу](screenshots/screen04.png)

### 3.4. Геопросторовий запит (`$near`)

```javascript
db.branches.find({
  location: {
    $near: {
      $geometry: { type: "Point", coordinates: [25.3254, 50.7472] },
      $maxDistance: 100000
    }
  }
}, { name: 1, city: 1, _id: 0 });
// Результат (філії в радіусі 100 км від центру Луцька):
// 1. Центральна бібліотека (Луцьк)
// 2. Філія №2 «Завокзальна» (Луцьк)
// 3. Філія «Рівненська» (Рівне)
```

![Скріншот 5. Перелік індексів колекції books (частина 1)](screenshots/screen05.png)

![Скріншот 6. Індекси books (частина 2) та геопросторовий запит $near](screenshots/screen06.png)

---

## 4. Агрегації, `$lookup`, View, текстовий пошук та версіонування (`scripts/03_aggregations_views_versioning.js`)

### 4.1. Агрегаційний pipeline

```javascript
// Підрахунок книг за жанрами та середня кількість сторінок
db.books.aggregate([
  { $unwind: "$genres" },
  { $group: { _id: "$genres", count: { $sum: 1 }, avg_pages: { $avg: "$pages" } } },
  { $sort: { count: -1, avg_pages: -1 } }
]);
```
Топ-жанри: `роман` (3 книги, сер. 352 стор.), `поезія` (3 книги, 175.3 стор.), `реалізм` (3 книги, 165.3 стор.), `романтизм` (3 книги, 154 стор.).

![Скріншот 7. Агрегаційний pipeline за жанрами (частина 1)](screenshots/screen07.png)

![Скріншот 8. Агрегація за жанрами (частина 2) та ТОП-5 активних читачів](screenshots/screen08.png)

### 4.2. Об'єднання колекцій (`$lookup`) та представлення (`View`)

```javascript
db.books.aggregate([
  { $lookup: { from: "authors", localField: "author_id", foreignField: "_id", as: "author_details" } },
  { $unwind: "$author_details" },
  { $project: { _id: 0, title: 1, publication_year: 1, "author_details.name": 1, "author_details.birth_year": 1 } }
]);

db.createView("available_books", "books", [
  { $match: { available: true } },
  { $project: { title: 1, author: 1, publication_year: 1, pages: 1, _id: 0 } }
]);
```

![Скріншот 9. Результат об'єднання $lookup між колекціями books та authors](screenshots/screen09.png)

![Скріншот 10. Результат $lookup (продовження) та вибірка з представлення available_books](screenshots/screen10.png)

### 4.3. Повнотекстовий пошук із підтримкою української мови

Вбудований текстовий індекс MongoDB не містить стеммера для української мови, тому при створенні індексу вказано `default_language: "none"` (токенізація без англійського стемінгу):
```javascript
db.books.createIndex(
  { title: "text", description: "text" },
  { default_language: "none", name: "idx_books_text_uk" }
);
db.books.find(
  { $text: { $search: "кохання Карпатах" } },
  { title: 1, author: 1, score: { $meta: "textScore" }, _id: 0 }
).sort({ score: { $meta: "textScore" } });
```
**Результат:** 1) *Тіні забутих предків* (`score: 1.111`), 2) *Маруся Чурай* (`score: 0.55`), 3) *Лісова пісня* (`score: 0.545`).  
*Примітка:* для морфологічного пошуку (врахування відмінків «Карпати» / «Карпатах») у production використовують **MongoDB Atlas Search** з аналізатором `lucene.ukrainian` або нормалізацію токенів у окремому полі на рівні додатку.

![Скріншот 11. Повнотекстовий пошук ($text) з оцінкою релевантності textScore](screenshots/screen11.png)

### 4.4. Система версіонування документів (`book_versions`)

Функція `updateBookWithVersion(...)` перед оновленням документа в `books` зберігає його повний знімок (`snapshot`) у колекцію `book_versions` з номером версії, автором зміни, причиною та часовою міткою, а в основному документі інкрементує `version`:
```javascript
function updateBookWithVersion(bookTitle, updates, updatedBy, reason) {
  const current = db.books.findOne({ title: bookTitle });
  if (!current) throw new Error("Книгу не знайдено: " + bookTitle);

  db.book_versions.insertOne({
    book_id: current._id,
    version: current.version || 1,
    snapshot: current,
    archived_at: new Date(),
    changed_by: updatedBy,
    reason: reason
  });

  db.books.updateOne(
    { _id: current._id },
    {
      $set: Object.assign({}, updates, { updated_at: new Date() }),
      $inc: { version: Int32(1) }
    }
  );
}

// Актуальний документ 'Кобзар': { title: 'Кобзар', pages: 264, version: 3 }
// Історія в 'book_versions':
//   version: 1 (pages: 238) — "Оновлення кількості сторінок та опису"
//   version: 2 (pages: 256) — "Виправлення верстки (додано передмову)"
```

![Скріншот 12. Версіонування документів: актуальна версія Кобзаря (v3) та архів book_versions](screenshots/screen12.png)

---

## 5. Автоматизоване резервне копіювання (`scripts/backup_restore.sh`)

Скрипт виконує:
1. Бінарний дамп усієї БД `library` командою `mongodump --db library` (10.6 MB).
2. Експорт колекції `books` у JSON командою `mongoexport --jsonArray --pretty` (10 записів).
3. Відновлення в тестову БД `library_restore_test` командою `mongorestore --nsFrom="library.*" --nsTo="library_restore_test.*"`:
   ```text
   50038 document(s) restored successfully. 0 document(s) failed to restore.
   ```
   Усі 6 колекцій, view `available_books` та всі індекси (включно з `2dsphere`, `TTL`, `text` і `unique`) успішно відновлено.

![Скріншот 13. Виконання mongodump та перелік файлів бінарного бекапу](screenshots/screen13.png)

![Скріншот 14. Експорт mongoexport у JSON та запуск mongorestore](screenshots/screen14.png)

![Скріншот 15. Процес відновлення колекцій та даних за допомогою mongorestore](screenshots/screen15.png)

![Скріншот 16. Відновлення індексів і перевірка кількості документів у library_restore_test](screenshots/screen16.png)

---

## 6. Порівняльний аналіз реляційного (PostgreSQL) та документного (MongoDB) підходів

На прикладі предметної області бібліотеки / книгарні (ЛР №4–5 на PostgreSQL проти ЛР №6 на MongoDB):

| Критерій | Реляційний підхід (PostgreSQL) | Документний підхід (MongoDB) |
| :--- | :--- | :--- |
| **Модель даних** | Нормалізована (3НФ): окремі таблиці `authors`, `books`, `genres`, `book_genres`, `ratings` | Денормалізована: вкладені об'єкти (`publisher`, `address`) і масиви (`genres`, `ratings`) прямо в документі `books` |
| **Зв'язані запити** | Потребує багатотабличних `JOIN` | Зазвичай один `find()` без об'єднань; за потреби — `$lookup` |
| **Схема та валідація** | Жорстка DDL-схема (`ALTER TABLE` для змін) | Гнучка схема + опціональна строга валідація `$jsonSchema` |
| **Цілісність посилань** | Вбудовані `FOREIGN KEY` (`ON DELETE RESTRICT/CASCADE`) | Контроль на рівні додатку або каскадні операції вручну |
| **Масштабування** | Переважно вертикальне, складніший шардинг | Нативна горизонтальна масштабованість (Replica Set + Sharding) |
| **Коли обирати** | Фінанси, облік замовлень/складу зі строгими ACID-зв'язками | Каталоги товарів із різними атрибутами, профілі, логи, геосервіси, контент |

---

## 7. Відповіді на контрольні запитання

1. **Основні відмінності між реляційними та документо-орієнтованими БД:** реляційні зберігають дані в таблицях зі строгою схемою та зв'язками `FOREIGN KEY` (доцільні для фінансових і транзакційних систем), документні — у BSON-документах із гнучкою структурою (доцільні для каталогів, CMS, аналітики подій і горизонтального масштабування).
2. **Що таке BSON і чим відрізняється від JSON:** BSON (Binary JSON) — двійкове представлення JSON-документів у MongoDB. На відміну від текстового JSON, BSON підтримує додаткові типи даних (`ObjectId`, `ISODate`, `Int32`, `Decimal128`, `BinData`), зберігає довжину елементів для швидкого парсингу та навігації без читання всього документа.
3. **Денормалізація в NoSQL:** зберігання пов'язаних даних разом в одному документі (наприклад, `genres` і `ratings` усередині `books`). Переваги: швидке читання одним запитом без `JOIN`; недоліки: дублювання даних і складніше масове оновлення при зміні спільних довідників.
4. **Агрегаційний pipeline:** конвеєр послідовної обробки документів через етапи (`stages`): `$match` (фільтрація), `$unwind` (розгортання масиву), `$group` (групування й агрегати `$sum`/`$avg`), `$project` (трансформація полів), `$sort`, `$limit`, `$lookup` (об'єднання з іншою колекцією).
5. **Індекси в MongoDB:** B-tree структури (і спеціалізовані індекси), що замінюють повний перебір колекції (`COLLSCAN`) на пошук за індексом (`IXSCAN`). Підтримувані типи: однопольні, складені (`compound`), мультиключові (для масивів), унікальні, текстові (`text`), геопросторові (`2dsphere`, `2d`), хешовані та `TTL`.
6. **`updateOne`, `updateMany` та `replaceOne`:** `updateOne` оновлює окремі поля першого знайденого документа через оператори (`$set`, `$inc`, `$push`); `updateMany` робить те саме для всіх відповідних документів; `replaceOne` повністю замінює весь документ новим об'єктом (зберігаючи лише `_id`).
7. **Валідація схеми через JSON Schema:** задається при `createCollection` або `collMod` у параметрі `validator: { $jsonSchema: { ... } }` із вказанням обов'язкових полів (`required`), типів (`bsonType`), діапазонів (`minimum`/`maximum`) і регулярних виразів (`pattern`).
8. **Зв'язки в MongoDB (вбудовування vs посилання):** вбудовані документи (`embedding`) підходять для зв'язків «1-до-1» або «1-до-небагатьох» із спільним читанням (адреса, рейтинги); посилання (`referencing` через `ObjectId` + `$lookup`) — для зв'язків «багато-до-багатьох» або коли дочірні сутності ростуть необмежено.
9. **Текстовий індекс:** індекс типу `"text"` на одному чи кількох рядкових полях для пошуку за ключовими словами через `$text: { $search: "..." }` із ранжуванням релевантності `$meta: "textScore"`. У колекції може бути лише один текстовий індекс.
10. **Стратегії масштабування (Replication vs Sharding):** **реплікація (Replica Set)** створює копії даних на кількох вузлах (`PRIMARY` + `SECONDARY`) для відмовостійкості та розподілу читання; **шардинг (Sharding)** розбиває велику колекцію горизонтально на частини (шарди) між різними серверами за ключем шардування (`shard key`) для масштабування запису й обсягу даних.

---

## 8. Висновки

У ході лабораторної роботи №6 було розгорнуто відмовостійкий 3-вузловий кластер MongoDB 8.0 (Replica Set `rs0`) та реалізовано повноцінну документну базу даних `library`. На практиці перевірено всі операції CRUD, агрегаційний pipeline, `$lookup`, представлення (`View`), валідацію `$jsonSchema`, геопросторові (`2dsphere`), `TTL`- та текстові індекси, систему версіонування документів і резервне копіювання (`mongodump`/`mongorestore`). Бенчмарк на 50 000 документах підтвердив, що складений індекс `{ author: 1, publication_year: -1 }` скорочує час запиту з `43–56 мс` (`COLLSCAN`) до `4–5 мс` (`IXSCAN`). Порівняння з PostgreSQL показало, що MongoDB значно гнучкіша для каталогів зі вкладеними структурами та горизонтального масштабування, проте вимагає уважнішого контролю цілісності посилань і денормалізованих даних на рівні додатку.
