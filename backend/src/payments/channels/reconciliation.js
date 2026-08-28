const malipo = require("./malipo");
const donationService = require("../../modules/donations/donation.service");

const STALE_AFTER_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Finds donations stuck in PENDING for longer than STALE_AFTER_MS and
 * checks their real status with Malipo directly — this catches cases
 * where the webhook never arrived (network blip, etc.) rather than
 * blindly assuming failure. Only falls back to FAILED "timed out" if
 * Malipo itself still says the transaction isn't resolved.
 */
async function reconcileStalePendingDonations() {
  const stale = await donationService.getStalePendingDonations(STALE_AFTER_MS);

  for (const donation of stale) {
    if (!donation.providerTransactionId) {
      // Payment request never even got a transaction ID back — genuinely
      // never started. Safe to mark FAILED without checking Malipo.
      await donationService.resolveFromWebhook(donation.id, {
        status: "FAILED",
        failureReason: "Payment was never started with the provider",
      });
      continue;
    }

    try {
      const enquiry = await malipo.enquireTransaction({ orderId: donation.id });
      const providerStatus = enquiry?.data?.status;

      if (providerStatus === "Completed") {
        await donationService.resolveFromWebhook(donation.id, {
          status: "SUCCESS",
        });
      } else if (providerStatus === "Failed") {
        await donationService.resolveFromWebhook(donation.id, {
          status: "FAILED",
          failureReason: "Payment declined or not completed on phone",
        });
      } else {
        // Still "Processing" per Malipo, but past our patience window —
        // donor likely abandoned the USSD prompt.
        await donationService.resolveFromWebhook(donation.id, {
          status: "FAILED",
          failureReason: "Payment timed out — not completed within 5 minutes",
        });
      }
    } catch (err) {
      console.error(
        `[reconciliation] Could not enquire donation ${donation.id}:`,
        err.message,
      );
      // Leave it PENDING — try again on the next sweep rather than
      // guessing wrong off a transient enquiry failure.
    }
  }

  if (stale.length > 0) {
    console.log(
      `[reconciliation] Processed ${stale.length} stale pending donation(s)`,
    );
  }
}

module.exports = { reconcileStalePendingDonations };
