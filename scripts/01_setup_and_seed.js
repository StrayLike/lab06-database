// ============================================================================
// Лабораторна робота №6 (Рівень 1 та 3):
// Створення БД 'library', JSON Schema валідація та наповнення колекцій даними
// ============================================================================

db = db.getSiblingDB("library");

// Очищення перед повторним запуском
["available_books", "books", "authors", "users", "branches", "sessions", "book_versions", "books_bench"].forEach(c => {
  db.getCollection(c).drop();
});

// 1. Рівень 3 — Створення колекції 'books' із валідацією JSON Schema
db.createCollection("books", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["title", "author", "publication_year", "available"],
      properties: {
        title: {
          bsonType: "string",
          minLength: 1,
          maxLength: 200,
          description: "Назва книги обов'язкова (1..200 символів)"
        },
        author: {
          bsonType: "string",
          minLength: 1,
          description: "Автор обов'язковий"
        },
        publication_year: {
          bsonType: "int",
          minimum: 1000,
          maximum: 2100,
          description: "Рік видання має бути цілим числом між 1000 та 2100"
        },
        pages: {
          bsonType: "int",
          minimum: 1,
          maximum: 10000,
          description: "Кількість сторінок (1..10000)"
        },
        isbn: {
          bsonType: "string",
          pattern: "^978-\\d{1,5}-\\d{1,7}-\\d{1,7}-\\d{1}$",
          description: "ISBN має відповідати формату 978-..."
        },
        genres: {
          bsonType: "array",
          items: { bsonType: "string" }
        },
        available: {
          bsonType: "bool"
        },
        version: {
          bsonType: "int",
          minimum: 1
        }
      }
    }
  },
  validationLevel: "strict"
});

db.createCollection("authors");
db.createCollection("users");
db.createCollection("branches");
db.createCollection("sessions");
db.createCollection("book_versions");

// 2. Рівень 1 — 10 документів у колекції 'authors' (вкладені документи та масиви)
db.authors.insertMany([
  { name: "Тарас Шевченко", birth_year: Int32(1814), death_year: Int32(1861), nationality: "український", genres: ["поезія", "драма"], biography: "Найвідоміший український поет, письменник, художник", awards: [{ title: "Академік гравюри", year: 1860 }] },
  { name: "Леся Українка", birth_year: Int32(1871), death_year: Int32(1913), nationality: "український", genres: ["драма", "поезія"], biography: "Видатна українська письменниця, поетеса, перекладачка", awards: [] },
  { name: "Іван Франко", birth_year: Int32(1856), death_year: Int32(1916), nationality: "український", genres: ["роман", "поезія", "публіцистика"], biography: "Письменник, поет, вчений, громадський діяч", awards: [{ title: "Доктор філософії Віденського університету", year: 1893 }] },
  { name: "Михайло Коцюбинський", birth_year: Int32(1864), death_year: Int32(1913), nationality: "український", genres: ["повість", "новела"], biography: "Український письменник-модерніст та імпресіоніст", awards: [] },
  { name: "Панас Мирний", birth_year: Int32(1849), death_year: Int32(1920), nationality: "український", genres: ["роман", "реалізм"], biography: "Український письменник-реаліст, драматург", awards: [] },
  { name: "Григорій Квітка-Основ'яненко", birth_year: Int32(1778), death_year: Int32(1843), nationality: "український", genres: ["повість", "комедія"], biography: "Засновник нової української прози", awards: [] },
  { name: "Василь Стефаник", birth_year: Int32(1871), death_year: Int32(1936), nationality: "український", genres: ["новела"], biography: "Майстер психологічної малої прози", awards: [] },
  { name: "Іван Багряний", birth_year: Int32(1906), death_year: Int32(1963), nationality: "український", genres: ["роман", "пригоди"], biography: "Український поет, прозаїк, публіцист", awards: [{ title: "Шевченківська премія (посмертно)", year: 1992 }] },
  { name: "Ліна Костенко", birth_year: Int32(1930), death_year: null, nationality: "український", genres: ["поезія", "історичний роман"], biography: "Шістдесятниця, поетеса-класик сучасної літератури", awards: [{ title: "Шевченківська премія", year: 1987 }] },
  { name: "Сергій Жадан", birth_year: Int32(1974), death_year: null, nationality: "український", genres: ["сучасна проза", "поезія"], biography: "Сучасний український письменник, поет і перекладач", awards: [{ title: "Премія миру німецьких книгарів", year: 2022 }] }
]);

// 3. Рівень 1 — 10 документів у колекції 'books'
db.books.insertMany([
  {
    title: "Кобзар", author: "Тарас Шевченко", publication_year: Int32(1840), pages: Int32(238),
    isbn: "978-966-03-4421-6", genres: ["поезія", "романтизм"], available: true, version: Int32(1),
    publisher: { name: "А-БА-БА-ГА-ЛА-МА-ГА", city: "Київ" },
    description: "Збірка віршів та поем Тараса Шевченка, духовний заповіт українського народу",
    ratings: [{ user: "ivan_petrov", score: 5, date: new Date("2025-01-12") }]
  },
  {
    title: "Лісова пісня", author: "Леся Українка", publication_year: Int32(1911), pages: Int32(128),
    isbn: "978-966-03-3918-2", genres: ["драма", "феєрія", "романтизм"], available: true, version: Int32(1),
    publisher: { name: "Видавництво Старого Лева", city: "Львів" },
    description: "Драма-феєрія про кохання Мавки і Лукаша за мотивами волинського фольклору",
    ratings: [{ user: "maria_kovalenko", score: 5, date: new Date("2025-02-05") }]
  },
  {
    title: "Захар Беркут", author: "Іван Франко", publication_year: Int32(1883), pages: Int32(256),
    isbn: "978-966-03-6127-5", genres: ["роман", "історична проза"], available: false, version: Int32(1),
    publisher: { name: "Фоліо", city: "Харків" },
    description: "Історичний роман про боротьбу карпатських горян проти монгольської навали",
    ratings: [{ user: "dmytro_bondar", score: 5, date: new Date("2025-01-20") }]
  },
  {
    title: "Тіні забутих предків", author: "Михайло Коцюбинський", publication_year: Int32(1911), pages: Int32(96),
    isbn: "978-966-03-5214-3", genres: ["повість", "романтизм", "модернізм"], available: true, version: Int32(1),
    publisher: { name: "Видавництво Старого Лева", city: "Львів" },
    description: "Поетична повість про кохання Івана та Марічки в Карпатах",
    ratings: [{ user: "ivan_petrov", score: 5, date: new Date("2025-02-14") }]
  },
  {
    title: "Хіба ревуть воли, як ясла повні", author: "Панас Мирний", publication_year: Int32(1880), pages: Int32(384),
    isbn: "978-966-03-4856-6", genres: ["роман", "реалізм"], available: true, version: Int32(1),
    publisher: { name: "Фоліо", city: "Харків" },
    description: "Соціально-побутовий роман про трагічну долю Чіпки Варениченка",
    ratings: [{ user: "anna_melnyk", score: 4, date: new Date("2025-03-01") }]
  },
  {
    title: "Каменярі", author: "Іван Франко", publication_year: Int32(1878), pages: Int32(64),
    isbn: "978-966-03-7841-9", genres: ["поезія", "реалізм"], available: true, version: Int32(1),
    publisher: { name: "Богдан", city: "Тернопіль" },
    description: "Збірка соціальної поезії та програмний вірш про боротьбу за свободу",
    ratings: []
  },
  {
    title: "Конотопська відьма", author: "Григорій Квітка-Основ'яненко", publication_year: Int32(1837), pages: Int32(112),
    isbn: "978-966-03-3762-1", genres: ["повість", "містика"], available: true, version: Int32(1),
    publisher: { name: "Фоліо", city: "Харків" },
    description: "Сатирично-фантастична повість про сотника Забрьоху",
    ratings: [{ user: "oleksandr_sydorov", score: 4, date: new Date("2025-03-10") }]
  },
  {
    title: "Камінний хрест", author: "Василь Стефаник", publication_year: Int32(1900), pages: Int32(48),
    isbn: "978-966-03-5427-7", genres: ["новела", "реалізм"], available: true, version: Int32(1),
    publisher: { name: "Видавництво Старого Лева", city: "Львів" },
    description: "Психологічна новела про прощання селянина з рідною землею",
    ratings: []
  },
  {
    title: "Тигролови", author: "Іван Багряний", publication_year: Int32(1944), pages: Int32(416),
    isbn: "978-966-03-3527-6", genres: ["роман", "пригоди"], available: true, version: Int32(1),
    publisher: { name: "А-БА-БА-ГА-ЛА-МА-ГА", city: "Київ" },
    description: "Пригодницький роман про боротьбу Григорія Многогрішного за волю",
    ratings: [{ user: "maksym_martyniuk", score: 5, date: new Date("2025-04-02") }]
  },
  {
    title: "Маруся Чурай", author: "Ліна Костенко", publication_year: Int32(1979), pages: Int32(224),
    isbn: "978-966-03-9910-5", genres: ["поезія", "історичний роман"], available: true, version: Int32(1),
    publisher: { name: "А-БА-БА-ГА-ЛА-МА-ГА", city: "Київ" },
    description: "Історичний роман у віршах про кохання та долю народної співачки",
    ratings: [{ user: "sofiia_polishchuk", score: 5, date: new Date("2025-04-15") }]
  }
]);

// 4. Рівень 1 — 10 документів у колекції 'users'
db.users.insertMany([
  { username: "ivan_petrov", email: "ivan.petrov@email.com", registration_date: new Date("2024-01-15"), borrowed_books: ["Кобзар", "Тіні забутих предків"], status: "active", address: { city: "Луцьк", street: "пр. Волі, 12" } },
  { username: "maria_kovalenko", email: "maria.kovalenko@email.com", registration_date: new Date("2024-02-20"), borrowed_books: ["Лісова пісня"], status: "active", address: { city: "Львів", street: "вул. Стрийська, 45" } },
  { username: "oleksandr_sydorov", email: "alex.sydorov@email.com", registration_date: new Date("2024-03-10"), borrowed_books: [], status: "active", address: { city: "Київ", street: "вул. Хрещатик, 22" } },
  { username: "anna_melnyk", email: "anna.melnyk@email.com", registration_date: new Date("2023-11-05"), borrowed_books: ["Хіба ревуть воли, як ясла повні"], status: "active", address: { city: "Рівне", street: "вул. Соборна, 18" } },
  { username: "dmytro_bondar", email: "dmytro.bondar@email.com", registration_date: new Date("2024-01-28"), borrowed_books: ["Захар Беркут", "Каменярі"], status: "suspended", address: { city: "Луцьк", street: "вул. Ковельська, 7" } },
  { username: "maksym_martyniuk", email: "maksym@bookstore.ua", registration_date: new Date("2024-04-01"), borrowed_books: ["Тигролови", "Кобзар", "Маруся Чурай"], status: "active", address: { city: "Луцьк", street: "вул. Лесі Українки, 30" } },
  { username: "sofiia_polishchuk", email: "sofiia@ukr.net", registration_date: new Date("2024-05-12"), borrowed_books: ["Маруся Чурай"], status: "active", address: { city: "Тернопіль", street: "бул. Шевченка, 5" } },
  { username: "andrii_savchenko", email: "andrii@gmail.com", registration_date: new Date("2024-06-18"), borrowed_books: ["Конотопська відьма", "Камінний хрест"], status: "active", address: { city: "Одеса", street: "вул. Дерибасівська, 10" } },
  { username: "nataliia_kravchenko", email: "nataliia@gmail.com", registration_date: new Date("2024-07-22"), borrowed_books: [], status: "active", address: { city: "Харків", street: "пр. Науки, 14" } },
  { username: "old_user", email: "old.user@email.com", registration_date: new Date("2023-05-01"), borrowed_books: [], status: "suspended", address: { city: "Дніпро", street: "пр. Яворницького, 50" } }
]);

// 5. Рівень 3 — Філії бібліотеки з GeoJSON координатами (для 2dsphere)
db.branches.insertMany([
  { name: "Центральна бібліотека (Луцьк)", city: "Луцьк", location: { type: "Point", coordinates: [25.3254, 50.7472] } },
  { name: "Філія №2 «Завокзальна» (Луцьк)", city: "Луцьк", location: { type: "Point", coordinates: [25.3520, 50.7580] } },
  { name: "Філія «Львівська»", city: "Львів", location: { type: "Point", coordinates: [24.0297, 49.8397] } },
  { name: "Філія «Рівненська»", city: "Рівне", location: { type: "Point", coordinates: [26.2516, 50.6199] } },
  { name: "Філія «Київська»", city: "Київ", location: { type: "Point", coordinates: [30.5234, 50.4501] } }
]);

// 6. Рівень 3 — Сесії користувачів (для TTL-індексу)
db.sessions.insertMany([
  { user: "maksym_martyniuk", token: "tok_abc123", created_at: new Date() },
  { user: "ivan_petrov", token: "tok_xyz789", created_at: new Date() }
]);

// 7. Тест валідації JSON Schema (некоректний документ має бути відхилений)
print("=== Тест JSON Schema валідації (спроба вставити publication_year: 3000) ===");
try {
  db.books.insertOne({
    title: "Некоректна книга",
    author: "Тест",
    publication_year: Int32(3000),
    available: true
  });
} catch (e) {
  print("ОЧІКУВАНА ПОМИЛКА ВАЛІДАЦІЇ:", e.message);
}

// 8. Генерація 50 000 документів у 'books_bench' для чесного тесту індексів (explain)
const bulk = [];
const authorsList = ["Тарас Шевченко", "Леся Українка", "Іван Франко", "Михайло Коцюбинський", "Ліна Костенко", "Сергій Жадан"];
const genresPool = ["поезія", "роман", "драма", "повість", "фантастика", "історія"];
for (let i = 1; i <= 50000; i++) {
  bulk.push({
    title: "Тестове видання №" + i,
    author: authorsList[i % authorsList.length],
    publication_year: 1900 + (i % 126),
    pages: 80 + (i % 600),
    genres: [genresPool[i % genresPool.length], genresPool[(i + 2) % genresPool.length]],
    available: (i % 4 !== 0)
  });
  if (bulk.length === 5000) {
    db.books_bench.insertMany(bulk);
    bulk.length = 0;
  }
}

print("=== Підсумок наповнення БД 'library' ===");
print("authors:", db.authors.countDocuments());
print("books:", db.books.countDocuments());
print("users:", db.users.countDocuments());
print("branches:", db.branches.countDocuments());
print("books_bench:", db.books_bench.countDocuments());
