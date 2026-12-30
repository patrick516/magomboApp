// lib/services/api/notification_api.dart

import '../api_service.dart';
import 'device_auth.dart';
import '../../models/app_notification.dart';

class NotificationApi {
  final _dio = ApiService.instance.client;

  Future<List<AppNotification>> list() async {
    final response = await _dio.get('/notifications', options: await deviceOptions());
    final List data = response.data['data'] as List;
    return data.map((json) => AppNotification.fromJson(json)).toList();
  }

  Future<void> markRead(String id) async {
    await _dio.post('/notifications/$id/read', options: await deviceOptions());
  }

  Future<void> markAllRead() async {
    await _dio.post('/notifications/read-all', options: await deviceOptions());
  }
}
