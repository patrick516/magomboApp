// lib/services/api/live_session_api.dart

import 'package:dio/dio.dart';
import '../api_service.dart';
import '../device_service.dart';
import '../../models/live_session.dart';
import '../../models/live_recording.dart';

class LiveSessionApi {
  final _dio = ApiService.instance.client;

  // Backend requires an identity on every live route; the app's identity
  // is its device id (same one used for the preacher PIN claim).
  Future<Options> _deviceOptions() async {
    final deviceId = await DeviceService.getDeviceId();
    return Options(headers: {'x-device-id': deviceId});
  }

  Future<LiveSession?> getCurrentLiveSession() async {
    final response =
        await _dio.get('/live-sessions/current', options: await _deviceOptions());
    final data = response.data['data'];
    if (data == null) return null;
    return LiveSession.fromJson(data);
  }

  Future<LiveSession> startLiveSession({
    required String preacherId,
    required String title,
    String? facebookVideoUrl,
  }) async {
    final response = await _dio.post(
      '/live-sessions',
      data: {
        'preacherId': preacherId,
        'title': title,
        if (facebookVideoUrl != null && facebookVideoUrl.isNotEmpty)
          'facebookVideoUrl': facebookVideoUrl,
      },
      options: await _deviceOptions(),
    );
    return LiveSession.fromJson(response.data['data']);
  }

  /// Ends the session. [discardRecording] asks the backend to also wipe
  /// this session's recording from the media server (best-effort).
  /// Returns how many segments were discarded, or null when the server
  /// did not report a count — e.g. an older backend that ignores the flag.
  Future<int?> endLiveSession(String id, {bool discardRecording = false}) async {
    final response = await _dio.post(
      '/live-sessions/$id/end',
      data: {'discardRecording': discardRecording},
      options: await _deviceOptions(),
    );
    final data = response.data['data'];
    if (!discardRecording || data is! Map<String, dynamic>) return null;
    final discarded = data['recordingDiscarded'];
    return discarded is int ? discarded : null;
  }

  /// Recorded past services from the self-hosted media server, newest first.
  Future<List<LiveRecording>> getRecordings() async {
    final response = await _dio.get(
      '/live-sessions/recordings',
      options: await _deviceOptions(),
    );
    final data = response.data['data'] as List<dynamic>? ?? [];
    return data
        .map((e) => LiveRecording.fromJson(e as Map<String, dynamic>))
        .toList();
  }

  /// Permanently deletes ONE recorded past service. Returns segments removed.
  Future<int> deleteRecording(String start) =>
      _deleteRecordings(start: start);

  /// Permanently deletes ALL recorded past services. Returns segments removed.
  Future<int> deleteAllRecordings() => _deleteRecordings();

  Future<int> _deleteRecordings({String? start}) async {
    final response = await _dio.delete(
      '/live-sessions/recordings',
      queryParameters: {if (start != null && start.isNotEmpty) 'start': start},
      options: await _deviceOptions(),
    );
    final data = response.data['data'];
    if (data is Map<String, dynamic> && data['deleted'] is num) {
      return (data['deleted'] as num).toInt();
    }
    return 0;
  }
}
