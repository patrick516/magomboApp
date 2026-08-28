import 'package:dio/dio.dart';
import '../api_service.dart';
import '../../models/donation.dart';

class DonationResult {
  final Donation donation;
  final bool success;
  final String? message;

  DonationResult({required this.donation, required this.success, this.message});
}

/// Result of polling GET /donations/:id/status — deliberately lightweight,
/// matching what the backend's unauthenticated status endpoint returns.
class DonationStatusResult {
  final String status; // PENDING | SUCCESS | FAILED
  final String? failureReason;

  DonationStatusResult({required this.status, this.failureReason});
}

class DonationApi {
  final _dio = ApiService.instance.client;

  Future<DonationStatusResult> getDonationStatus(String id) async {
    final response = await _dio.get('/donations/$id/status');
    final data = response.data['data'];
    return DonationStatusResult(
      status: data['status'] as String,
      failureReason: data['failureReason'] as String?,
    );
  }

  Future<List<Donation>> listDonations() async {
    final response = await _dio.get('/donations');
    final List data = response.data['data'] as List;
    return data.map((json) => Donation.fromJson(json)).toList();
  }

  Future<DonationResult> createDonation(Donation donation) async {
    try {
      final response = await _dio.post('/donations', data: donation.toJson());
      return DonationResult(
        donation: Donation.fromJson(response.data['data']),
        success: response.data['success'] as bool? ?? true,
        message: response.data['message'] as String?,
      );
        } on DioException catch (e) {
      // A 502 from a failed Mpamba/Airtel attempt still carries the saved
      // donation record — surface it instead of just rethrowing.
      final data = e.response?.data;
      if (data != null && data['data'] != null) {
        return DonationResult(
          donation: Donation.fromJson(data['data']),
          success: false,
          message: data['message'] as String? ?? 'Payment failed',
        );
      }
      // Validation errors (e.g. amount below minimum) fail BEFORE a
      // donation is ever created — no 'data' to return, just a message.
      if (data != null && data['message'] != null) {
        throw Exception(data['message'] as String);
      }
      rethrow;
    }
  }
}