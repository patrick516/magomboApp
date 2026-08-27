require("dotenv").config();
const { mpamba } = require("./channels/mpamba");

async function main() {
  try {
    const result = await mpamba.processPayment({
      amount: 1000,
      currency: "MWK",
      msisdn: "265991234567",
      reference: "test-order-001",
      trans_id: "test-order-001",
      platform: "web",
    });

    console.log("Result:", result);

    if (result.success) {
      console.log("Payment succeeded");
    } else {
      console.log("Payment failed:", result.message);
    }
  } catch (err) {
    console.error("Threw an error:", err.constructor.name, "-", err.message);
  }
}

main();
