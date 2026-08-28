const donationService = require("./donation.service");
const malipo = require("../../payments/channels/malipo");

const MIN_MOBILE_MONEY_AMOUNT = 50; // Empirically observed — Malipo doesn't document this explicitly.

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
    if (
      (method === "MPAMBA" || method === "AIRTEL") &&
      Number(amount) < MIN_MOBILE_MONEY_AMOUNT
    ) {
      return res.status(400).json({
        success: false,
        message: `Minimum amount for mobile money is MWK ${MIN_MOBILE_MONEY_AMOUNT}`,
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
            customerReference: null,
          },
        );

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

    res.status(201).json({ success: true, data: donation });
  } catch (err) {
    next(err);
  }
}

async function listDonations(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const result = await donationService.listDonations({ page, limit });
    res.json({
      success: true,
      data: result.donations,
      meta: {
        page: result.page,
        limit: result.limit,
        total: result.total,
        totalPages: result.totalPages,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getMalipoBalance(req, res, next) {
  try {
    const [collection, disbursement] = await Promise.all([
      malipo.getCollectionBalance(),
      malipo.getDisbursementBalance(),
    ]);
    res.json({
      success: true,
      data: {
        collection: collection.data,
        disbursement: disbursement.data,
      },
    });
  } catch (err) {
    next(err);
  }
}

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
