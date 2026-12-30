// lib/services/api/testimony_api.dart

import '../api_service.dart';
import 'device_auth.dart';
import '../../models/testimony.dart';

class TestimonyApi {
  final _dio = ApiService.instance.client;

  Future<void> createTestimony(Testimony testimony) async {
    await _dio.post('/testimonies', data: testimony.toJson());
  }

  /// Member feed — everything published and not archived.
  Future<List<Testimony>> listApprovedTestimonies() async {
    final response = await _dio.get('/testimonies');
    final List data = response.data['data'] as List;
    return data.map((json) => Testimony.fromJson(json)).toList();
  }

  /// Pastor view — every testimony (read/archive state included).
  Future<List<Testimony>> listAll({String? from, String? to}) async {
    final response = await _dio.get(
      '/testimonies/admin/all',
      queryParameters: {
        if (from != null) 'from': from,
        if (to != null) 'to': to,
      },
      options: await deviceOptions(),
    );
    final List data = response.data['data'] as List;
    return data.map((json) => Testimony.fromJson(json)).toList();
  }

  Future<Testimony> markRead(String id) async {
    final response = await _dio.patch(
      '/testimonies/$id/read',
      options: await deviceOptions(),
    );
    return Testimony.fromJson(response.data['data'] as Map<String, dynamic>);
  }

  Future<Testimony> setArchived(String id, bool archived) async {
    final response = await _dio.patch(
      '/testimonies/$id/archive',
      data: {'archived': archived},
      options: await deviceOptions(),
    );
    return Testimony.fromJson(response.data['data'] as Map<String, dynamic>);
  }

  Future<void> delete(String id) async {
    await _dio.delete('/testimonies/$id', options: await deviceOptions());
  }
}
