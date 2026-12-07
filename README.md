# SKU Stocks

Сервис синхронизирует остатки товаров из CSV-файла с Wildberries.

## Требования

- Docker и Docker Compose
- Для локального запуска без Docker: Node.js 20+, npm и PostgreSQL

## Запуск через Docker

```powershell
docker compose up --build -d
docker compose ps
docker compose logs -f api
```

Интерфейс будет доступен по адресу `http://localhost:8080`, API — `http://localhost:3000`.

Остановить сервисы:

```powershell
docker compose down
```

Данные PostgreSQL сохраняются в Docker volume `postgres_data`.

## Настройка

Создайте в корне проекта файл `.env`. Для Docker можно начать с:

```env
NODE_ENV=development
PORT=3000

POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=sku_stocks
DB_HOST=db
DB_PORT=5432

BASIC_FETCH_ON=false
WB_API=<токен Wildberries>
STOCKS_CSV_PATH=/app/stocks/stocks.csv
WB_CARDS_LIST=<endpoint списка карточек WB>
WB_UPDATE_STOCKS=<endpoint обновления остатков WB>
```

CSV-файл размещается в `stocks-folder/stocks.csv`. Формат:

```csv
баркод;остаток
2001422773112;197
2033146468852;71
```

## Локальный запуск backend

```powershell
cd stocks-backend
npm install
npm run start:dev
```

Для локальной базы задайте `DB_HOST`, `POSTGRES_*` и остальные переменные в `.env` корня проекта.

## Основные endpoints

- `GET /stocks/status` — состояние последнего обновления.
- `POST /stocks/run` — ручной запуск обновления.
- `GET /stocks/errors` — журнал ошибок обновления с кодами и баркодами.

## Что не удалось реализовать/спорные моменты

- Требование по одному запросу для одного баркода нереализуемо в текущем виде API вб. Я решил отправлять обновления остатков пакетами по 1000. При получении ошибки вб обычно указывает на проблемные баркоды. При последующих попытках эти баркоды исключаются и логгируются
- Для обновления остатков метод вб требует айди склада. Для тестового задания я взял один конкретный айди из списка указанного кабинета.

