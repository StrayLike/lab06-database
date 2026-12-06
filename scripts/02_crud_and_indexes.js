// ============================================================================
// Лабораторна робота №6 (Рівень 1, 2, 3):
// CRUD-операції, складні запити, індекси (прості, складені, 2dsphere, TTL)
// та порівняння продуктивності (COLLSCAN vs IXSCAN)
// ============================================================================

db = db.getSiblingDB("library");

print("\n=== 1. CRUD: READ (прості та складні запити) ===");
print("Доступні книги (проєкція):");
printjson(db.books.find({ available: true }, { title: 1, author: 1, pages: 1, _id: 0 }).limit(4).toArray());

print("Складний запит ($and + $gte/$lte + $in + $regex):");
printjson(db.books.find({
  $and: [
    { publication_year: { $gte: 1840, $lte: 1980 } },
    { genres: { $in: ["поезія", "роман"] } },
    { title: { $regex: /а/i } }
  ]
}, { title: 1, author: 1, publication_year: 1, _id: 0 }).toArray());

print("\n=== 2. CRUD: UPDATE ($set, $push, $inc) ===");
printjson(db.books.updateOne({ title: "Кобзар" }, { $set: { available: false } }));
printjson(db.books.updateOne(
  { title: "Лісова пісня" },
  { $push: { ratings: { user: "maksym_martyniuk", score: 5, date: new Date() } } }
));
printjson(db.books.updateOne({ title: "Тіні забутих предків" }, { $inc: { borrowed_count: 1 } }));
// Повертаємо доступність "Кобзаря" у true для подальших кроків
db.books.updateOne({ title: "Кобзар" }, { $set: { available: true } });

print("\n=== 3. CRUD: INSERT & DELETE (на тимчасових документах) ===");
db.books.insertMany([
  { title: "Тимчасова книга 1", author: "Тест", publication_year: Int32(2020), available: false, temp: true },
  { title: "Тимчасова книга 2", author: "Тест", publication_year: Int32(2021), available: false, temp: true }
]);
print("Видалення тимчасових книг:", JSON.stringify(db.books.deleteMany({ temp: true, available: false })));
print("Видалення призупиненого old_user:", JSON.stringify(db.users.deleteOne({ status: "suspended", username: "old_user" })));

print("\n=== 4. Бенчмарк ДО створення індексів (books_bench, 50 000 документів) ===");
const beforePlan = db.books_bench.find({ author: "Іван Франко", publication_year: { $gte: 2010 } })
  .sort({ publication_year: -1 })
  .explain("executionStats");
print("План ДО індексу:", JSON.stringify({
  stage: beforePlan.queryPlanner.winningPlan.inputStage.stage || beforePlan.queryPlanner.winningPlan.stage,
  executionTimeMillis: beforePlan.executionStats.executionTimeMillis,
  totalDocsExamined: beforePlan.executionStats.totalDocsExamined,
  nReturned: beforePlan.executionStats.nReturned
}));

print("\n=== 5. Створення індексів (Рівень 1, 2, 3) ===");
// Прості, складені, унікальні на 'books'
db.books.createIndex({ title: 1 });
db.books.createIndex({ author: 1, publication_year: -1 });
db.books.createIndex({ isbn: 1 }, { unique: true });

// Складений індекс на 'books_bench' для порівняння продуктивності
db.books_bench.createIndex({ author: 1, publication_year: -1 });

// Геопросторовий індекс 2dsphere (Рівень 3)
db.branches.createIndex({ location: "2dsphere" });

// TTL індекс для автоматичного видалення сесій через 3600 с (Рівень 3)
db.sessions.createIndex({ created_at: 1 }, { expireAfterSeconds: 3600 });

print("Індекси колекції 'books':");
printjson(db.books.getIndexes().map(i => ({ name: i.name, key: i.key })));

print("\n=== 6. Бенчмарк ПІСЛЯ створення індексу (books_bench) ===");
const afterPlan = db.books_bench.find({ author: "Іван Франко", publication_year: { $gte: 2010 } })
  .sort({ publication_year: -1 })
  .explain("executionStats");
print("План ПІСЛЯ індексу:", JSON.stringify({
  stage: afterPlan.queryPlanner.winningPlan.inputStage ? afterPlan.queryPlanner.winningPlan.inputStage.stage : afterPlan.queryPlanner.winningPlan.stage,
  executionTimeMillis: afterPlan.executionStats.executionTimeMillis,
  totalKeysExamined: afterPlan.executionStats.totalKeysExamined,
  totalDocsExamined: afterPlan.executionStats.totalDocsExamined,
  nReturned: afterPlan.executionStats.nReturned
}));

print("\n=== 7. Геопросторовий запит ($near — філії в межах 100 км від центру Луцька) ===");
printjson(db.branches.find({
  location: {
    $near: {
      $geometry: { type: "Point", coordinates: [25.3254, 50.7472] },
      $maxDistance: 100000
    }
  }
}, { name: 1, city: 1, _id: 0 }).toArray());
