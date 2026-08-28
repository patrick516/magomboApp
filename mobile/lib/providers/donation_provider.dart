// lib/providers/donation_provider.dart

import 'dart:async';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../models/donation.dart';
import '../repositories/donation_repository.dart';
import '../services/api/donation_api.dart';
import '../services/device_service.dart';

enum DonationSubmitState {
  idle,
  submitting,
  awaitingPayment,
  success,
  failure,
  // Payment is still PENDING after we've stopped polling — not a failure,
  // just unresolved. The webhook may still update it later; the donor
  // should check their giving history.
  stillProcessing,
}

class DonationSubmission {
  final DonationSubmitState state;
  final String? bankReference;
  final String? errorMessage;

  const DonationSubmission({
    this.state = DonationSubmitState.idle,
    this.bankReference,
    this.errorMessage,
  });

  DonationSubmission copyWith({
    DonationSubmitState? state,
    String? bankReference,
    String? errorMessage,
  }) {
    return DonationSubmission(
      state: state ?? this.state,
      bankReference: bankReference ?? this.bankReference,
      errorMessage: errorMessage,
    );
  }
}

class DonationNotifier extends Notifier<DonationSubmission> {
  final _donationApi = DonationApi();
  final _donationRepository = DonationRepository();

  static const _pollInterval = Duration(seconds: 3);
  static const _pollTimeout = Duration(seconds: 30);

  @override
  DonationSubmission build() => const DonationSubmission();

  Future<void> submit({
    required double amount,
    required DonationCategory category,
    required String method,
    required bool isAnonymous,
    String? donorFirstName,
    String? donorLastName,
    String? donorPosition,
    String? donorLocation,
    String? phoneNumber,
  }) async {
    state = state.copyWith(state: DonationSubmitState.submitting);

    try {
      final deviceId = await DeviceService.getDeviceId();

      final draft = Donation(
        id: '', // backend assigns the real id
        amount: amount,
        category: category,
        method: method,
        isAnonymous: isAnonymous,
        donorFirstName: donorFirstName,
        donorLastName: donorLastName,
        donorPosition: donorPosition,
        donorLocation: donorLocation,
        donorPhone: phoneNumber,
        deviceId: deviceId,
        createdAt: DateTime.now().toIso8601String(),
      );

      if (method == 'BANK_TRANSFER') {
        // Manual/asynchronous — no gateway call. Stay PENDING, give the
        // donor a reference to quote.
        final result = await _donationApi.createDonation(draft);
        await _donationRepository.insert(result.donation);
        state = state.copyWith(
          state: DonationSubmitState.success,
          bankReference: result.donation.id.substring(0, 8).toUpperCase(),
        );
        return;
      }

      // Mpamba/Airtel: this call only STARTS the payment — a USSD/STK
      // prompt is sent to the donor's phone. The real result (Completed/
      // Failed) arrives later via a webhook to our backend, so we poll
      // for it here instead of trusting this response as final.
      state = state.copyWith(state: DonationSubmitState.awaitingPayment);
      final result = await _donationApi.createDonation(draft);
      await _donationRepository.insert(result.donation);

      if (!result.success) {
        // The request to start the payment itself failed (e.g. provider
        // error before the donor's phone was even reached) — this IS final.
        state = state.copyWith(
          state: DonationSubmitState.failure,
          errorMessage: result.message ?? 'Payment could not be started. Please try again.',
        );
        return;
      }

      final resolved = await _pollForResolution(result.donation.id);

      if (resolved == null) {
        // Timed out waiting — still genuinely unresolved, not a failure.
        state = state.copyWith(
          state: DonationSubmitState.stillProcessing,
          errorMessage: 'Still processing. Check your giving history in a moment.',
        );
        return;
      }

      // Reflect the final status in local giving history too.
      await _donationRepository.insert(
        Donation(
          id: result.donation.id,
          amount: result.donation.amount,
          category: result.donation.category,
          method: result.donation.method,
          status: resolved.status == 'SUCCESS' ? DonationStatus.success : DonationStatus.failed,
          reference: result.donation.reference,
          isAnonymous: result.donation.isAnonymous,
          donorFirstName: result.donation.donorFirstName,
          donorLastName: result.donation.donorLastName,
          donorPosition: result.donation.donorPosition,
          donorLocation: result.donation.donorLocation,
          donorPhone: result.donation.donorPhone,
          deviceId: result.donation.deviceId,
          createdAt: result.donation.createdAt,
          synced: true,
        ),
      );

      state = state.copyWith(
        state: resolved.status == 'SUCCESS' ? DonationSubmitState.success : DonationSubmitState.failure,
        errorMessage: resolved.status == 'SUCCESS'
            ? null
            : (resolved.failureReason ?? 'Payment was not completed. Please try again.'),
      );
       } catch (e) {
      state = state.copyWith(
        state: DonationSubmitState.failure,
        // Exception.toString() prefixes "Exception: " — strip it so the
        // donor sees a clean message instead of Dart's debug formatting.
        errorMessage: e.toString().replaceFirst('Exception: ', ''),
      );
    }
  }

  /// Polls GET /donations/:id/status every [_pollInterval] until it
  /// resolves (SUCCESS/FAILED) or [_pollTimeout] is reached. Returns null
  /// on timeout — the caller should treat that as "still processing",
  /// not as a failure.
  Future<DonationStatusResult?> _pollForResolution(String donationId) async {
    final deadline = DateTime.now().add(_pollTimeout);

    while (DateTime.now().isBefore(deadline)) {
      await Future.delayed(_pollInterval);
      try {
        final result = await _donationApi.getDonationStatus(donationId);
        if (result.status != 'PENDING') return result;
      } catch (_) {
        // A transient network blip while polling shouldn't abandon the
        // whole flow — just try again next interval.
      }
    }

    return null;
  }

  void reset() => state = const DonationSubmission();
}

final donationProvider =
    NotifierProvider<DonationNotifier, DonationSubmission>(DonationNotifier.new);