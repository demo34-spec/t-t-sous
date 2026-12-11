import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.PORT || 3000);
const MAX_BODY_BYTES = 16 * 1024;
const SESSION_TTL_MS = 15 * 60 * 1000;

const PRODUCTS = {
  "ti-boutey": {
    name: "Ti boutèy chak jou",
    description: "Dlo nan boutèy · 12 boutèy · 500 ml",
    price: 450
  },
  "gwo-galon": {
    name: "Gwo galon",
    description: "Dlo nan galon · 5 galon",
    price: 300
  },
  "bwat-fanmi": {
    name: "Bwat pou fanmi",
    description: "Dlo nan boutèy · 24 boutèy · 500 ml",
    price: 800
  }
};

const PAYMENT_METHODS = {
  cash: "Lajan kach lè livrezon",
  moncash: "MonCash (similasyon)",
  natcash: "NatCash (similasyon)"
};

const STATIC_FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/payment.html": ["payment.html", "text/html; charset=utf-8"],
  "/engagement.html": ["engagement.html", "text/html; charset=utf-8"],
  "/sandbox-checkout.html": ["sandbox-checkout.html", "text/html; charset=utf-8"],
  "/styles.css": ["styles.css", "text/css; charset=utf-8"],
  "/script.js": ["script.js", "text/javascript; charset=utf-8"],
  "/purification-process.svg": ["purification-process.svg", "image/svg+xml"]
};

const sessions = new Map();

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(data));
}

async function readJson(request) {
  if (!request.headers["content-type"]?.toLowerCase().startsWith("application/json")) {
    throw new HttpError(415, "Voye done yo kòm application/json.");
  }

  const chunks = [];
  let byteLength = 0;
  for await (const chunk of request) {
    byteLength += chunk.length;
    if (byteLength > MAX_BODY_BYTES) {
      throw new HttpError(413, "Demann nan twò gwo.");
    }
    chunks.push(chunk);
  }

  if (byteLength === 0) {
    throw new HttpError(400, "Kò demann nan vid.");
  }

  let value;
  try {
    value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "JSON demann nan pa valab.");
  }

  if (!value || Array.isArray(value) || typeof value !== "object") {
    throw new HttpError(400, "Kò demann nan dwe yon objè JSON.");
  }
  return value;
}

function assertOnlyKeys(value, allowedKeys) {
  if (Object.keys(value).some((key) => !allowedKeys.includes(key))) {
    throw new HttpError(400, "Demann nan gen chan ki pa sipòte.");
  }
}

function serializeSession(session) {
  return {
    id: session.id,
    productName: session.productName,
    productDescription: session.productDescription,
    quantity: session.quantity,
    totalAmount: session.totalAmount,
    currency: "HTG",
    paymentMethod: session.paymentMethod,
    paymentMethodLabel: PAYMENT_METHODS[session.paymentMethod],
    status: session.status,
    simulation: true
  };
}

function findSession(id) {
  const session = sessions.get(id);
  if (!session) {
    throw new HttpError(404, "Nou pa jwenn sesyon sa a.");
  }
  if (Date.now() - session.createdAt > SESSION_TTL_MS) {
    sessions.delete(id);
    throw new HttpError(410, "Sesyon sa a ekspire. Kòmanse yon nouvo tès.");
  }
  return session;
}

async function handleApi(request, response, requestUrl) {
  if (request.method === "GET" && requestUrl.pathname === "/api/health") {
    sendJson(response, 200, { status: "ok", mode: "local-simulation", realPayments: false });
    return;
  }

  if (request.method === "POST" && requestUrl.pathname === "/api/checkout/sessions") {
    const body = await readJson(request);
    assertOnlyKeys(body, ["productId", "quantity", "paymentMethod"]);

    const product = PRODUCTS[body.productId];
    if (!product) {
      throw new HttpError(400, "Pwodwi sa a pa valab.");
    }
    if (!Number.isInteger(body.quantity) || body.quantity < 1 || body.quantity > 12) {
      throw new HttpError(400, "Kantite a dwe yon nonb antye ant 1 ak 12.");
    }
    if (!Object.hasOwn(PAYMENT_METHODS, body.paymentMethod)) {
      throw new HttpError(400, "Metòd peman sa a pa sipòte.");
    }

    const id = randomUUID();
    const session = {
      id,
      productName: product.name,
      productDescription: product.description,
      quantity: body.quantity,
      totalAmount: product.price * body.quantity,
      paymentMethod: body.paymentMethod,
      status: "pending",
      createdAt: Date.now()
    };
    sessions.set(id, session);

    sendJson(response, 201, {
      ...serializeSession(session),
      redirectUrl: `/sandbox-checkout.html?session=${encodeURIComponent(id)}`
    });
    return;
  }

  const completionMatch = requestUrl.pathname.match(/^\/api\/checkout\/sessions\/([0-9a-f-]{36})\/complete$/i);
  if (request.method === "POST" && completionMatch) {
    const body = await readJson(request);
    assertOnlyKeys(body, ["decision"]);
    const session = findSession(completionMatch[1]);
    if (session.status !== "pending") {
      throw new HttpError(409, "Sesyon sa a deja fini.");
    }

    const allowedDecisions = session.paymentMethod === "cash"
      ? { confirm: "cash_order_simulated" }
      : {
          approve: "approved_simulated",
          decline: "declined_simulated",
          cancel: "cancelled_simulated"
        };
    if (!Object.hasOwn(allowedDecisions, body.decision)) {
      throw new HttpError(400, "Rezilta tès sa a pa valab pou metòd sa a.");
    }
    session.status = allowedDecisions[body.decision];
    sendJson(response, 200, serializeSession(session));
    return;
  }

  const sessionMatch = requestUrl.pathname.match(/^\/api\/checkout\/sessions\/([0-9a-f-]{36})$/i);
  if (request.method === "GET" && sessionMatch) {
    sendJson(response, 200, serializeSession(findSession(sessionMatch[1])));
    return;
  }

  sendJson(response, 404, { error: "Nou pa jwenn API sa a." });
}

export function createAppServer() {
  return createServer(async (request, response) => {
    const requestUrl = new URL(request.url, "http://localhost");

    try {
      if (requestUrl.pathname.startsWith("/api/")) {
        await handleApi(request, response, requestUrl);
        return;
      }

      if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { Allow: "GET, HEAD", "Content-Type": "text/plain; charset=utf-8" });
        response.end("Method Not Allowed");
        return;
      }

      const staticFile = STATIC_FILES[requestUrl.pathname];
      if (!staticFile) {
        response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        response.end("Not Found");
        return;
      }

      const content = await readFile(path.join(ROOT, staticFile[0]));
      response.writeHead(200, {
        "Content-Type": staticFile[1],
        "X-Content-Type-Options": "nosniff"
      });
      response.end(request.method === "HEAD" ? undefined : content);
    } catch (error) {
      if (error instanceof HttpError) {
        sendJson(response, error.status, { error: error.message });
        return;
      }

      console.error("Local sandbox request failed:", error);
      sendJson(response, 500, { error: "Sèvè sandbox lan rankontre yon erè." });
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createAppServer();
  server.listen(PORT, HOST, () => {
    console.log(`Tèt Sous sandbox ap mache nan http://${HOST}:${PORT}`);
  });
}
