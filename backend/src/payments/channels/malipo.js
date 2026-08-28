const axios = require("axios");

const BASE_URL = process.env.MALIPO_BASE_URL;

// Confirmed via GET /account/payment-channels
const PSP_IDS = { AIRTEL: 1, MPAMBA: 2 };

function collectionCredentials() {
  return {
    apiKey: process.env.MALIPO_COLLECTION_API_KEY,
    appId: process.env.MALIPO_COLLECTION_APP_ID,
  };
}

function disbursementCredentials() {
  return {
    apiKey: process.env.MALIPO_DISBURSEMENT_API_KEY,
    appId: process.env.MALIPO_DISBURSEMENT_APP_ID,
  };
}

/**
 * Fires a payment request to Malipo (v2) — ALWAYS uses the collection
 * account, since this is money coming IN from a donor.
 */
async function requestPayment({
  method,
  merchantTrxId,
  customerPhone,
  amount,
}) {
  const psp_id = PSP_IDS[method];
  if (!psp_id) throw new Error(`Unsupported Malipo method: ${method}`);

  const { apiKey, appId } = collectionCredentials();

  const response = await axios.post(
    `${BASE_URL}/transactions/collect`,
    {
      order_id: merchantTrxId,
      msisdn: customerPhone,
      psp_id,
      amount,
    },
    {
      headers: { "x-api-key": apiKey, "x-app-id": appId },
      timeout: 15000,
    },
  );

  return response.data;
}

/**
 * Reconciliation check, keyed by OUR order_id — uses the collection
 * account, since this checks the status of a donation, not a payout.
 */
async function enquireTransaction({ orderId }) {
  const { apiKey, appId } = collectionCredentials();
  const response = await axios.get(`${BASE_URL}/transactions/${orderId}/find`, {
    headers: { "x-api-key": apiKey, "x-app-id": appId },
    timeout: 15000,
  });
  return response.data;
}

/**
 * Balance of the COLLECTION account — where donor money actually lands.
 * This is the number that matters for "how much have we received."
 */
async function getCollectionBalance() {
  const { apiKey, appId } = collectionCredentials();
  const response = await axios.get(`${BASE_URL}/account/balance`, {
    headers: { "x-api-key": apiKey, "x-app-id": appId },
    timeout: 15000,
  });
  return response.data;
}

/**
 * Balance of the DISBURSEMENT account — where funds sit after being
 * manually/automatically moved out for withdrawal.
 */
async function getDisbursementBalance() {
  const { apiKey, appId } = disbursementCredentials();
  const response = await axios.get(`${BASE_URL}/account/balance`, {
    headers: { "x-api-key": apiKey, "x-app-id": appId },
    timeout: 15000,
  });
  return response.data;
}

module.exports = {
  requestPayment,
  enquireTransaction,
  getCollectionBalance,
  getDisbursementBalance,
};
