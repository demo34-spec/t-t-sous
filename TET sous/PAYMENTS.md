# Tèt Sous checkout sandbox

This is a local-only simulation for testing the website's checkout flow. It is
not connected to MonCash or NatCash, does not move money, does not send orders
to the Tèt Sous team, and must not be used to collect payment credentials.

## Run it

1. Install Node.js 18 or newer if it is not already installed.
2. Open a terminal in this project folder.
3. Run `npm start`.
4. Open `http://127.0.0.1:3000` and choose a product.
5. On the payment page, choose a method and click **Kontinye nan sandbox lan**.
6. On the sandbox page, simulate an approved or declined mobile-money result.

The server binds to `127.0.0.1` by default so the demo is available only on the
local computer. Session data is held in memory for 15 minutes and is erased
when the server stops.

Run the API tests with `npm test`.

## Sandbox API

All routes are served by `server.mjs`. API requests and responses use JSON.

### Health check

`GET /api/health`

Returns the sandbox mode and confirms that real payments are disabled.

### Create a simulated checkout session

`POST /api/checkout/sessions`

Example request:

```json
{
  "productId": "ti-boutey",
  "quantity": 2,
  "paymentMethod": "moncash"
}
```

Supported `productId` values are `ti-boutey`, `gwo-galon`, and `bwat-fanmi`.
Quantity must be an integer from 1 to 12. Supported methods are `cash`,
`moncash`, and `natcash`. The server calculates the total from its own catalog;
it does not accept a price from the browser.

The response includes the calculated total, a random session ID, and a
`redirectUrl` for the local sandbox checkout sheet. No phone number, PIN,
password, API key, or other payment credential is accepted.

### Read a session

`GET /api/checkout/sessions/{sessionId}`

Returns the simulated order summary and current status. Sessions expire after
15 minutes.

### Complete a simulation

`POST /api/checkout/sessions/{sessionId}/complete`

For `moncash` and `natcash`, the request body may use `approve`, `decline`, or
`cancel` as the `decision`. For cash-on-delivery, use `confirm`. The response
status ends in `_simulated` to make clear that no real transaction occurred.

## Before accepting real payments

Replace this local simulation only after the business has a merchant account
and official provider integration documentation. A real integration needs
server-side provider authentication, verified payment callbacks/status checks,
HTTPS, and private server configuration for merchant secrets. Never collect
customers' wallet PINs or passwords on this website. Do not deploy this demo
server as a production payment service.
