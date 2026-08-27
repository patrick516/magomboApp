const axios = require("axios");

const BASE_URL = process.env.MALIPO_BASE_URL;
const APP_ID = process.env.MALIPO_APP_ID;

// Confirmed via GET /account/payment-channels
const PSP_IDS = { AIRTEL: 1, MPAMBA: 2 };

function apiKeyFor() {
  return process.env.MALIPO_API_KEY;
}

/**
 * Fires a payment request to Malipo (v2). A 201 here just means the
 * USSD/STK prompt was sent to the donor's phone — status comes back as
 * "Processing", not a final result. The real outcome (Completed/Failed)
 * arrives later via the IPN callback at MALIPO_CALLBACK_URL.
 */
async function requestPayment({
  method,
  merchantTrxId,
  customerPhone,
  amount,
}) {
  const psp_id = PSP_IDS[method];
  if (!psp_id) throw new Error(`Unsupported Malipo method: ${method}`);

  const response = await axios.post(
    `${BASE_URL}/transactions/collect`,
    {
      order_id: merchantTrxId,
      msisdn: customerPhone,
      psp_id,
      amount,
    },
    {
      headers: {
        "x-api-key": apiKeyFor(),
        "x-app-id": APP_ID,
      },
      timeout: 15000,
    },
  );

  return response.data; // { status: "Processing", message, keys: { order_id, transaction_id } }
}
/**
 * Manual reconciliation check, keyed by OUR order_id (not Malipo's
 * transaction_id). Not called automatically yet — available for support
 * lookups or a future reconciliation job.
 */
async function enquireTransaction({ orderId }) {
  const response = await axios.get(`${BASE_URL}/transactions/${orderId}/find`, {
    headers: {
      "x-api-key": apiKeyFor(),
      "x-app-id": APP_ID,
    },
    timeout: 15000,
  });
  return response.data;
}

async function getBalance() {
  const response = await axios.get(`${BASE_URL}/account/balance`, {
    headers: {
      "x-api-key": apiKeyFor(),
      "x-app-id": APP_ID,
    },
    timeout: 15000,
  });
  return response.data; // { status, data: { account_number, account_name, currency, cleared_balance, as_of } }
}

module.exports = { requestPayment, enquireTransaction, getBalance };
