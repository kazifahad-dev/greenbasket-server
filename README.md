# 🛒 GreenBasket Server

REST API for **GreenBasket**, a multi-vendor smart grocery marketplace and delivery system. Built with Express 5, TypeScript and MongoDB, deployed on Vercel.

## 🔗 Links

| | |
|---|---|
| **Live API health check** | https://greenbasket-server-delta.vercel.app/api/health |
| **Live website** | https://greenbasket-client-eight.vercel.app |
| **Client repository** | https://github.com/kazifahad-dev/greenbasket-client |

## 🎯 Purpose

The server is the single source of truth for the marketplace. It authenticates users, enforces role permissions, stores products and orders, calculates prices and stock, validates payments with SSLCommerz, builds dashboard statistics with MongoDB aggregation and powers the Gemini AI assistant.

## ✨ Features

- **Authentication:** Better Auth with email/password and Google; roles `admin`, `manager`, `customer`; admin role cannot be self-assigned; role changes through the profile API are blocked; deactivated users are rejected
- **Password policy:** minimum 6 characters with uppercase and lowercase letters, enforced on the server
- **Authorization:** `requireAuth(...roles)` middleware on every protected route; managers can only touch their own store, products and orders
- **Catalogue:** categories (admin), stores and products (manager) with validation, such as discount price must be lower than the price
- **Search and pagination:** text search, category / store / price / stock / offer filters, sorting and paging, all built with a MongoDB aggregation `$facet`
- **Orders:** MongoDB transaction creates one order per store, reduces stock atomically and fixes a delivery charge of ৳60 per store order; prices are read from the database, never from the client
- **Payments:** SSLCommerz sandbox with transaction validation (status, transaction id, currency, amount), IPN endpoint, fail and cancel handling, plus Cash on Delivery
- **Dashboards:** aggregation pipelines for admin, manager and customer statistics, including orders by status and monthly sales
- **AI assistant:** Gemini (`@google/genai`) with a system prompt built from live in-stock products, JSON-structured replies, timeout and retry handling
- **Errors:** central error handler and 404 handler; validation and cast errors return clean 400 responses

## 🧩 API overview

| Area | Endpoints | Access |
|---|---|---|
| Health | `GET /`, `GET /api/health` | Public |
| Auth | `/api/auth/*` (sign up, sign in, sign out, Google, session) | Public / session |
| Categories | `GET /api/categories` | Public |
| | `POST /api/categories`, `DELETE /api/categories/:id` | Admin |
| Stores | `GET /api/stores` | Public |
| | `POST /api/stores`, `GET` / `PATCH /api/stores/mine` | Manager |
| Products | `GET /api/products`, `GET /api/products/:id` | Public |
| | `GET /api/products/mine`, `POST`, `PATCH /:id`, `DELETE /:id` | Manager |
| Orders | `POST /api/orders`, `GET /api/orders/my`, `PATCH /api/orders/:id/cancel` | Customer |
| | `GET /api/orders/store`, `PATCH /api/orders/:id/status` | Manager |
| Payments | `POST /api/payments/init` | Customer |
| | `POST /api/payments/success`, `/fail`, `/cancel`, `/ipn` | SSLCommerz callbacks |
| Stats | `GET /api/stats/admin`, `/manager`, `/customer` | Per role |
| Admin | `GET /api/admin/managers`, `PATCH /api/admin/managers/:id/status`, `GET /api/admin/transactions` | Admin |
| AI | `POST /api/ai/chat` | Logged in |

## 🗄️ Data models

- **Store:** name, address, image, manager id (one store per manager), active flag
- **Category:** name, image
- **Product:** name, description, image, store, category, unit, price, discount price, stock
- **Order:** order number, customer, store, items, delivery details, subtotal, discount, delivery charge, total, payment method (COD or SSLCommerz), payment status, transaction id, status
- Users, sessions and accounts are managed by Better Auth in the same database

## 📦 npm packages

| Package | Purpose |
|---|---|
| `express` | HTTP server and routing (v5) |
| `mongoose` | MongoDB models, validation, aggregation, transactions |
| `mongodb` | Native driver used by Better Auth |
| `better-auth`, `@better-auth/mongo-adapter` | Authentication, sessions, Google login |
| `@google/genai` | Gemini AI client |
| `cors` | Cross-origin control |
| `dotenv` | Environment variables for local development |
| `typescript`, `tsx`, `@types/*` | TypeScript build and dev runner |

## ⚙️ Environment variables

Copy `.env.example` to `.env` and fill in the values. Names only are committed, never the secrets.

| Variable | Description |
|---|---|
| `PORT` | Local port (default 5000) |
| `MONGODB_URI` | MongoDB Atlas connection string including the database name |
| `BETTER_AUTH_SECRET` | Long random secret for signing sessions |
| `BETTER_AUTH_URL` | Public URL of the website users visit (the client URL in production) |
| `CLIENT_URL` | Client URL, used for trusted origins and payment redirects |
| `SSL_STORE_ID`, `SSL_STORE_PASSWORD` | SSLCommerz sandbox credentials |
| `GEMINI_API_KEY` | Google AI Studio key |
| `GEMINI_MODEL` | Gemini model name |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth credentials |

- **AI assistant:** Gemini (`@google/genai`) with a system prompt built from live in-stock products, JSON-structured replies, retry and usage-limit handling
| `nodemailer` | Password reset email |
| `SMTP_USER`, `SMTP_PASS` | Gmail address and App Password for reset emails |

## 🚀 Run locally

```bash
git clone https://github.com/kazifahad-dev/greenbasket-server.git
cd greenbasket-server
npm install
cp .env.example .env
npm run dev
```

The API starts on http://localhost:5000 and `GET /api/health` reports the database connection.

Scripts: `npm run dev` (watch mode), `npm run build` (compile), `npm run typecheck`.

## ☁️ Deployment (Vercel)

`api/index.js` exposes the compiled Express app as a serverless function and `vercel.json` rewrites all paths to it. Set the environment variables above in the Vercel project, allow Vercel access in MongoDB Atlas (Network Access), and set `BETTER_AUTH_URL` and `CLIENT_URL` to the deployed client URL so cookies and payment callbacks work.