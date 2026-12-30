// lib/services/api/prayer_request_api.dart

import '../api_service.dart';
import 'device_auth.dart';
import '../../models/prayer_request.dart';

class PrayerRequestApi {
  final _dio = ApiService.instance.client;

  Future<void> createPrayerRequest(PrayerRequestSubmission request) async {
    await _dio.post('/prayer-requests', data: request.toJson());
  }

  /// Inbox for pastors — all approved pastors see all requests.
  Future<List<PrayerRequest>> list({String? status}) async {
    final response = await _dio.get(
      '/prayer-requests',
      queryParameters: {if (status != null && status != 'ALL') 'status': status},
      options: await deviceOptions(),
    );
    final List data = response.data['data'] as List;
    return data.map((json) => PrayerRequest.fromJson(json)).toList();
  }

  /// Claim as a prayer item. Throws DioException(409) when another pastor
  /// already claimed it — response carries `claimedBy`.
  Future<PrayerRequest> claim(String id) async {
    final response = await _dio.post(
      '/prayer-requests/$id/claim',
      options: await deviceOptions(),
    );
    return PrayerRequest.fromJson(response.data['data'] as Map<String, dynamic>);
  }

  Future<PrayerRequest> markDone(String id) async {
    final response = await _dio.post(
      '/prayer-requests/$id/prayed',
      options: await deviceOptions(),
    );
    return PrayerRequest.fromJson(response.data['data'] as Map<String, dynamic>);
  }
}
