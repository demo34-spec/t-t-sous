const menuToggle = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector("#primary-nav");

if (menuToggle && primaryNav) {
  menuToggle.addEventListener("click", () => {
    const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isOpen));
    menuToggle.setAttribute("aria-label", isOpen ? "Louvri meni an" : "Fèmen meni an");
    primaryNav.classList.toggle("is-open", !isOpen);
  });

  primaryNav.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("a")) {
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Louvri meni an");
      primaryNav.classList.remove("is-open");
    }
  });
}

const currentYear = document.querySelector("#current-year");
if (currentYear) {
  currentYear.textContent = String(new Date().getFullYear());
}

const checkoutContent = document.querySelector("#checkout-content");
const checkoutError = document.querySelector("#checkout-error");
const checkoutForm = document.querySelector("#checkout-form");

if (checkoutContent && checkoutError && checkoutForm) {
  const products = {
    "ti-boutey": {
      name: "Ti boutèy chak jou",
      description: "Dlo nan boutèy · 12 boutèy · 500 ml",
      price: 450,
      image: "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=850&q=85",
      imageAlt: "Boutèy dlo fre pou pote avèk ou"
    },
    "gwo-galon": {
      name: "Gwo galon",
      description: "Dlo nan galon · 5 galon",
      price: 300,
      image: "https://images.unsplash.com/photo-1523362628745-0c100150b504?auto=format&fit=crop&w=850&q=85",
      imageAlt: "Yon boutèy dlo an vè ki kapab sèvi ankò"
    },
    "bwat-fanmi": {
      name: "Bwat pou fanmi",
      description: "Dlo nan boutèy · 24 boutèy · 500 ml",
      price: 800,
      image: "https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=850&q=85",
      imageAlt: "Boutèy dlo fre nan yon anbyans senp"
    }
  };

  const productId = new URLSearchParams(window.location.search).get("product");
  const product = products[productId];

  if (product) {
    checkoutError.hidden = true;
    checkoutContent.hidden = false;

    document.querySelector("#summary-title").textContent = product.name;
    document.querySelector("#summary-description").textContent = product.description;
    document.querySelector("#summary-unit-price").textContent = `${product.price} G`;
    const summaryImage = document.querySelector("#summary-image");
    summaryImage.src = product.image;
    summaryImage.alt = product.imageAlt;

    const quantityInput = document.querySelector("#order-quantity");
    const summaryQuantity = document.querySelector("#summary-quantity");
    const summaryTotal = document.querySelector("#summary-total");
    const checkoutStatus = document.querySelector("#checkout-status");

    const updateSummary = () => {
      const quantity = Number(quantityInput.value);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 12) {
        summaryQuantity.textContent = "—";
        summaryTotal.textContent = "—";
        return;
      }

      summaryQuantity.textContent = String(quantity);
      summaryTotal.textContent = `${product.price * quantity} G`;
    };

    quantityInput.addEventListener("input", updateSummary);
    checkoutForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const quantity = Number(quantityInput.value);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 12) {
        checkoutStatus.textContent = "Chwazi yon kantite ant 1 ak 12.";
        return;
      }

      const selectedMethod = checkoutForm.querySelector('input[name="payment-method"]:checked');
      if (!selectedMethod) {
        checkoutStatus.textContent = "Chwazi yon opsyon peman pou kontinye.";
        return;
      }

      const submitButton = checkoutForm.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      checkoutStatus.textContent = "N ap prepare sesyon demonstrasyon an…";

      try {
        const response = await fetch("/api/checkout/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            productId,
            quantity,
            paymentMethod: selectedMethod.value
          })
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || "Nou pa t kapab prepare sesyon an.");
        }

        window.location.assign(result.redirectUrl);
      } catch (error) {
        checkoutStatus.textContent = error instanceof Error
          ? error.message
          : "Nou pa t kapab kontakte sèvè sandbox lan.";
        submitButton.disabled = false;
      }
    });

    updateSummary();
  }
}

const sandboxSession = new URLSearchParams(window.location.search).get("session");
const sandboxContent = document.querySelector("#sandbox-content");
const sandboxError = document.querySelector("#sandbox-error");

if (sandboxContent && sandboxError) {
  const sandboxStatus = document.querySelector("#sandbox-status");
  const sandboxActions = document.querySelector("#sandbox-actions");
  const sessionIdInput = document.querySelector("#sandbox-session-id");
  const decisionButtons = sandboxActions.querySelectorAll("button[data-decision]");

  const showError = (message) => {
    sandboxError.textContent = message;
    sandboxError.hidden = false;
    sandboxContent.hidden = true;
  };

  const loadSession = async () => {
    if (!sandboxSession) {
      showError("Nou pa jwenn sesyon sandbox lan. Retounen nan paj pwodwi yo epi eseye ankò.");
      return;
    }

    try {
      const response = await fetch(`/api/checkout/sessions/${encodeURIComponent(sandboxSession)}`);
      const session = await response.json();
      if (!response.ok) {
        throw new Error(session.error || "Nou pa t kapab jwenn sesyon sandbox lan.");
      }

      document.querySelector("#sandbox-product").textContent = session.productName;
      document.querySelector("#sandbox-description").textContent = `${session.quantity} × ${session.productDescription}`;
      document.querySelector("#sandbox-total").textContent = `${session.totalAmount} ${session.currency}`;
      document.querySelector("#sandbox-method").textContent = session.paymentMethodLabel;
      sessionIdInput.value = session.id;
      sandboxContent.hidden = false;
      sandboxActions.hidden = session.status !== "pending";
      sandboxActions.querySelectorAll("[data-online]").forEach((button) => {
        button.hidden = session.paymentMethod === "cash";
      });
      sandboxActions.querySelector("[data-cash]").hidden = session.paymentMethod !== "cash";

      if (session.status !== "pending") {
        renderSandboxResult(session.status);
      } else {
        sandboxStatus.textContent = "Chwazi yon rezilta pou konplete demonstrasyon an.";
      }
    } catch (error) {
      showError(error instanceof Error ? error.message : "Nou pa t kapab kontakte sèvè sandbox lan.");
    }
  };

  const renderSandboxResult = (status) => {
    const messages = {
      approved_simulated: "Peman demonstrasyon an make kòm reyisi. Pa gen lajan ki deplase.",
      declined_simulated: "Peman demonstrasyon an make kòm echwe. Pa gen lajan ki deplase.",
      cancelled_simulated: "Sesyon demonstrasyon an anile.",
      cash_order_simulated: "Kòmand lajan kach demonstrasyon an konfime. Pa gen kòmand reyèl ki voye."
    };
    sandboxStatus.textContent = messages[status] || "Estati sesyon sandbox lan pa rekonèt.";
    sandboxActions.hidden = true;
    document.querySelector("#sandbox-result").hidden = false;
  };

  sandboxActions.addEventListener("click", async (event) => {
    const button = event.target instanceof Element
      ? event.target.closest("button[data-decision]")
      : null;
    if (!button) return;

    decisionButtons.forEach((decisionButton) => {
      decisionButton.disabled = true;
    });
    sandboxStatus.textContent = "N ap mete ajou rezilta demonstrasyon an…";

    try {
      const response = await fetch(`/api/checkout/sessions/${encodeURIComponent(sessionIdInput.value)}/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision: button.dataset.decision })
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Nou pa t kapab mete ajou sesyon an.");
      }
      renderSandboxResult(result.status);
    } catch (error) {
      sandboxStatus.textContent = error instanceof Error
        ? error.message
        : "Nou pa t kapab kontakte sèvè sandbox lan.";
      decisionButtons.forEach((decisionButton) => {
        decisionButton.disabled = false;
      });
    }
  });

  loadSession();
}

const phChart = document.querySelector("#ph-chart");
const clarityChart = document.querySelector("#clarity-chart");

if (phChart && clarityChart) {
  const createSeries = (center, spread, length) =>
    Array.from({ length }, () => center + (Math.random() - 0.5) * spread);
  const phSeries = createSeries(7.1, 0.5, 24);
  const claritySeries = createSeries(0.8, 0.5, 24);

  const updateChart = (chart, values, min, max, lineSelector, pointSelector) => {
    const points = values.map((value, index) => {
      const x = 30 + (560 * index) / (values.length - 1);
      const y = 165 - ((value - min) / (max - min)) * 135;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const lastPoint = points[points.length - 1].split(",");
    chart.querySelector(lineSelector).setAttribute("points", points.join(" "));
    chart.querySelector(pointSelector).setAttribute("cx", lastPoint[0]);
    chart.querySelector(pointSelector).setAttribute("cy", lastPoint[1]);
  };

  const updateDemonstration = () => {
    phSeries.push(Math.max(6.7, Math.min(7.6, phSeries[phSeries.length - 1] + (Math.random() - 0.5) * 0.2)));
    claritySeries.push(Math.max(0.2, Math.min(1.8, claritySeries[claritySeries.length - 1] + (Math.random() - 0.5) * 0.25)));
    phSeries.shift();
    claritySeries.shift();

    updateChart(phChart, phSeries, 6, 9, ".chart-line", ".chart-point");
    updateChart(clarityChart, claritySeries, 0, 3, ".chart-line", ".chart-point");
    document.querySelector("#ph-value").textContent = phSeries[phSeries.length - 1].toFixed(1);
    document.querySelector("#clarity-value").textContent = claritySeries[claritySeries.length - 1].toFixed(2);
    const time = new Date().toLocaleTimeString("ht-HT", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    document.querySelector("#ph-update").textContent = `Mizajou demonstrasyon: ${time}`;
    document.querySelector("#clarity-update").textContent = `Mizajou demonstrasyon: ${time}`;
  };

  updateDemonstration();
  window.setInterval(updateDemonstration, 4000);
}
