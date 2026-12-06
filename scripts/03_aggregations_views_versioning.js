// ============================================================================
// Лабораторна робота №6 (Рівень 2 та 3):
// Агрегаційні pipeline, $lookup, View, текстовий пошук, версіонування документів
// ============================================================================

db = db.getSiblingDB("library");

print("\n=== 1. Агрегація: Підрахунок книг за жанрами ($unwind + $group + $sort) ===");
printjson(db.books.aggregate([
  { $unwind: "$genres" },
  { $group: { _id: "$genres", count: { $sum: 1 }, avg_pages: { $avg: "$pages" } } },
  { $sort: { count: -1, avg_pages: -1 } }
]).toArray());

print("\n=== 2. Агрегація: Статистика по століттях ===");
printjson(db.books.aggregate([
  {
    $project: {
      title: 1,
      author: 1,
      century: { $ceil: { $divide: ["$publication_year", 100] } }
    }
  },
  {
    $group: {
      _id: "$century",
      books_count: { $sum: 1 },
      authors: { $addToSet: "$author" }
    }
  },
  { $sort: { _id: 1 } }
]).toArray());

print("\n=== 3. Агрегація: ТОП-5 активних читачів за кількістю взятих книг ===");
printjson(db.users.aggregate([
  { $match: { status: "active" } },
  { $project: { username: 1, city: "$address.city", borrowed_count: { $size: "$borrowed_books" }, _id: 0 } },
  { $sort: { borrowed_count: -1 } },
  { $limit: 5 }
]).toArray());

print("\n=== 4. $lookup: Об'єднання книг із даними авторів (аналог SQL JOIN) ===");
db.authors.find().forEach(function(author) {
  db.books.updateMany({ author: author.name }, { $set: { author_id: author._id } });
});

printjson(db.books.aggregate([
  {
    $lookup: {
      from: "authors",
      localField: "author_id",
      foreignField: "_id",
      as: "author_details"
    }
  },
  { $unwind: "$author_details" },
  {
    $project: {
      _id: 0,
      title: 1,
      publication_year: 1,
      "author_details.name": 1,
      "author_details.birth_year": 1
    }
  },
  { $limit: 5 }
]).toArray());

print("\n=== 5. Представлення (View): available_books ===");
db.available_books.drop();
db.createView("available_books", "books", [
  { $match: { available: true } },
  { $project: { title: 1, author: 1, publication_year: 1, pages: 1, _id: 0 } }
]);
print("Книги в наявності до 1900 року (через View):");
printjson(db.available_books.find({ publication_year: { $lt: 1900 } }).toArray());

print("\n=== 6. Текстовий пошук (text індекс із default_language: 'none' для української) ===");
db.books.createIndex(
  { title: "text", description: "text" },
  { default_language: "none", name: "idx_books_text_uk" }
);
print("Пошук за словами 'кохання Карпатах' із сортуванням за релевантністю:");
printjson(db.books.find(
  { $text: { $search: "кохання Карпатах" } },
  { title: 1, author: 1, score: { $meta: "textScore" }, _id: 0 }
).sort({ score: { $meta: "textScore" } }).toArray());

print("\n=== 7. Рівень 3: Система версіонування документів (book_versions) ===");
function updateBookWithVersion(bookTitle, updates, updatedBy, reason) {
  const current = db.books.findOne({ title: bookTitle });
  if (!current) {
    throw new Error("Книгу не знайдено: " + bookTitle);
  }
  const currentVersion = current.version || 1;
  // Зберігаємо попередню версію в архівну колекцію book_versions
  db.book_versions.insertOne({
    book_id: current._id,
    version: currentVersion,
    snapshot: current,
    archived_at: new Date(),
    changed_by: updatedBy,
    reason: reason
  });
  // Оновлюємо основний документ та інкрементуємо номер версії
  db.books.updateOne(
    { _id: current._id },
    {
      $set: Object.assign({}, updates, { updated_at: new Date() }),
      $inc: { version: Int32(1) }
    }
  );
}

updateBookWithVersion(
  "Кобзар",
  { pages: Int32(256), description: "Доповнене академічне видання збірки віршів Тараса Шевченка" },
  "maksym_martyniuk",
  "Оновлення кількості сторінок та опису"
);
updateBookWithVersion(
  "Кобзар",
  { pages: Int32(264) },
  "maksym_martyniuk",
  "Виправлення верстки (додано передмову)"
);

print("Актуальна версія документа 'Кобзар':");
printjson(db.books.findOne({ title: "Кобзар" }, { title: 1, version: 1, pages: 1, updated_at: 1, _id: 0 }));

print("Історія версій у колекції 'book_versions':");
printjson(db.book_versions.find(
  { "snapshot.title": "Кобзар" },
  { version: 1, "snapshot.pages": 1, changed_by: 1, reason: 1, archived_at: 1, _id: 0 }
).sort({ version: 1 }).toArray());
