const donationService = require("./donation.service");
const malipo = require("../../payments/channels/malipo");

async function createDonation(req, res, next) {
  try {
    const {
      amount,
      category,
      method,
      reference,
      isAnonymous,
      donorFirstName,
      donorLastName,
      donorPosition,
      donorLocation,
      donorPhone,
      deviceId,
    } = req.body;

    if (!amount || !category || !method) {
      return res.status(400).json({
        success: false,
        message: "amount, category and method are required",
      });
    }
    if ((method === "MPAMBA" || method === "AIRTEL") && !donorPhone) {
      return res.status(400).json({
        success: false,
        message: "donorPhone is required for mobile money payments",
      });
    }

    let donation = await donationService.createDonation({
      amount,
      category,
      method,
      reference,
      isAnonymous,
      donorFirstName,
      donorLastName,
      donorPosition,
      donorLocation,
      donorPhone,
      deviceId,
    });

    if (method === "MPAMBA" || method === "AIRTEL") {
      try {
        const result = await malipo.requestPayment({
          method,
          merchantTrxId: donation.id,
          customerPhone: donorPhone,
          amount: Number(amount),
        });

        donation = await donationService.attachProviderTransaction(
          donation.id,
          {
            providerTransactionId: result.keys.transaction_id,
            customerReference: null, // not present on the initial collect response — arrives later via webhook
          },
        );

        // Payment is NOT resolved yet — the donor still needs to confirm on
        // their phone. Malipo's webhook will flip this to SUCCESS/FAILED.
        return res.status(202).json({
          success: true,
          awaitingConfirmation: true,
          data: donation,
          message: "Check your phone to complete the payment.",
        });
      } catch (paymentErr) {
        donation = await donationService.updateStatus(
          donation.id,
          "FAILED",
          `Could not start payment: ${paymentErr.message}`,
        );
        return res.status(502).json({
          success: false,
          data: donation,
          message: "Payment provider error — please try again",
        });
      }
    }

    // Non-mobile-money methods (BANK_TRANSFER): unchanged, just persisted.
    res.status(201).json({ success: true, data: donation });
  } catch (err) {
    next(err);
  }
}

async function listDonations(req, res, next) {
  try {
    const donations = await donationService.listDonations();
    res.json({ success: true, data: donations });
  } catch (err) {
    next(err);
  }
}

// Live balance sitting in the actual Malipo account — separate from our
// own DB's "Total Received" (a sum of SUCCESS donations we recorded).
// These should normally match, but this is the real source of truth.
async function getMalipoBalance(req, res, next) {
  try {
    const result = await malipo.getBalance();
    res.json({ success: true, data: result.data });
  } catch (err) {
    next(err);
  }
}

// Lightweight, unauthenticated — the mobile app polls this to find out
// when its own donation resolves. Deliberately returns only the status
// fields, not full donor details, since this endpoint has no auth.
async function getDonationStatus(req, res, next) {
  try {
    const donation = await donationService.getDonationById(req.params.id);
    if (!donation) {
      return res.status(404).json({ success: false, message: "Not found" });
    }
    res.json({
      success: true,
      data: {
        id: donation.id,
        status: donation.status,
        failureReason: donation.failureReason,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!["PENDING", "SUCCESS", "FAILED"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "status must be PENDING, SUCCESS, or FAILED",
      });
    }
    const donation = await donationService.updateStatus(req.params.id, status);
    res.json({ success: true, data: donation });
  } catch (err) {
    next(err);
  }
}
async function malipoWebhook(req, res) {
  try {
    // v2 field names: merchant_txn_id (not merchant_trx_id), customer_ref
    // (not customer_reference). This is OUR order_id, i.e. donation.id.
    const { status, merchant_txn_id, customer_ref, transaction_id } = req.body;

    if (!merchant_txn_id || !["Completed", "Failed"].includes(status)) {
      console.error("[donations] Malformed Malipo webhook payload:", req.body);
      return res.sendStatus(400);
    }

    await donationService.resolveFromWebhook(merchant_txn_id, {
      status: status === "Completed" ? "SUCCESS" : "FAILED",
      failureReason:
        status === "Failed"
          ? "Payment declined or not completed on phone"
          : undefined,
    });

    if (customer_ref) {
      await donationService.attachProviderTransaction(merchant_txn_id, {
        providerTransactionId: transaction_id,
        customerReference: customer_ref,
      });
    }
  } catch (err) {
    console.error("[donations] Error processing Malipo webhook:", err.message);
  }

  res.sendStatus(200);
}

module.exports = {
  createDonation,
  listDonations,
  getMalipoBalance,
  getDonationStatus,
  updateStatus,
  malipoWebhook,
};
