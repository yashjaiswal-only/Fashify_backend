# Fashify API

The backend for [Fashify](https://fashify-client.netlify.app/), an online clothes shop. It handles accounts, products, carts, wishlists, orders and PayPal payments.

**[Live shop](https://fashify-client.netlify.app/)** · **[Shop code](https://github.com/yashjaiswal-only/Fashify_client)**

Built with Node.js, Express, MongoDB (Mongoose), JSON Web Tokens, bcrypt and the PayPal Orders API. Hosted on Vercel, with the database on MongoDB Atlas.

## How a payment is checked

```mermaid
sequenceDiagram
    participant Shop
    participant API
    participant PayPal
    Shop->>API: Chosen items and the total shown
    API->>API: Price the items from the database
    API->>PayPal: Create a payment for that amount
    API->>API: Save the order as "awaiting"
    API-->>Shop: Payment ID
    Shop->>PayPal: Shopper approves
    Shop->>API: Capture this payment
    API->>PayPal: Capture
    PayPal-->>API: Status, amount and currency
    API->>API: Check them, then mark the order paid
    API-->>Shop: Order
```

- **Prices come from the database.** If the total the shopper saw is different, the order is refused with a clear message instead of charging a surprise amount.
- **The order is saved before any money moves**, so a paid order can't get lost. Unpaid ones stay hidden from the order lists and the income report.
- **Capturing is safe to repeat.** A second request returns the same order, and PayPal is given the same request ID, so a retry can't charge twice.
- **The amount and currency PayPal reports must match the order** before it counts as paid.
- **A declined payment keeps the cart**, and the shopper is told why.

The code is in [`routes/order.js`](routes/order.js) and [`paypal.js`](paypal.js).

## Other safeguards

- Passwords are hashed with bcrypt and never sent back when you sign up, sign in or edit a profile.
- Carts, wishlists and orders can be opened only by their owner or an admin.
- Editing a profile copies a fixed list of fields, so nobody can make themselves an admin.
- Login turns its input into text first, which blocks MongoDB query injection.
- Orders accept 1 to 10 of an item, and only sizes and colours the product really has.

## Speed

- Product answers are cached at Vercel's edge for a minute, and an older copy is shown while a new one is fetched.
- The PayPal setup answers without waiting for the database, so checkout isn't held up when the server has been idle.

## Run it on your computer

You need Node.js 22 and a MongoDB database. A free MongoDB Atlas cluster works.

```bash
git clone https://github.com/yashjaiswal-only/Fashify_backend.git
cd Fashify_backend
npm install
cp .env.example .env
npm run dev
```

Fill in `.env` before the last step:

| Name | Needed | What it is |
| --- | --- | --- |
| `MONGO_URL` | Yes | MongoDB connection string |
| `JWT_SEC` | Yes | Long random text used to sign sign-in tokens |
| `PORT` | No | Defaults to 5000 |
| `REACT_APP_PAYPAL_CLIENT_ID` | For PayPal | From developer.paypal.com, under Apps & Credentials |
| `PAYPAL_CLIENT_SECRET` | For PayPal | The secret for the same app |
| `PAYPAL_API` | No | Defaults to PayPal's test mode |
| `SHOP_URL` | No | Where PayPal sends buyers back to. Defaults to the live shop |

An empty database is filled with 21 demo products on the first start. Without the PayPal values, the shop offers only cash on delivery.

## Routes

Every route starts with `/api`. Signed-in requests send the header `token: Bearer <accessToken>`.

| Route | What it does | Who |
| --- | --- | --- |
| `POST /auth/register` | Create an account | Anyone |
| `POST /auth/login` | Sign in and get a token | Anyone |
| `GET /products` | List products, with `?category=` or `?new=true` | Anyone |
| `GET /products/find/:id` | One product | Anyone |
| `POST /products`, `PUT` and `DELETE /products/:id` | Manage products | Admin |
| `GET /carts/find/:userid`, `PUT /carts/:userid` | Read and save a cart | Owner |
| `GET /wishlist/find/:userid`, `PUT /wishlist/:userid` | Read and save a wishlist | Owner |
| `POST /orders/:userid` | Order with cash on delivery | Owner |
| `POST /orders/:userid/paypal` | Start a PayPal payment | Owner |
| `POST /orders/:userid/paypal/:paypalId/capture` | Take and check the payment | Owner |
| `GET /orders/find/:userid` | A shopper's orders | Owner |
| `GET /orders`, `PUT` and `DELETE /orders/:id` | Manage orders | Admin |
| `GET /orders/income` | Recent sales, by month | Admin |
| `PUT /users/:userid` | Edit a profile | Owner |
| `GET /users`, `GET /users/stats` | List users and count sign-ups | Admin |
| `GET /config/paypal` | The public PayPal client ID, or empty when PayPal is off | Anyone |

Admins can also use the owner routes.

## What I would improve next

- Automated tests kept in this repository
- Counting stock, instead of only marking a product as in stock or not
- Shorter sign-in sessions with refresh tokens
- PayPal webhooks, to finish payments that PayPal holds for review
