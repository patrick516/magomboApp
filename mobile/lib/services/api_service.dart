import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';

class ApiService {
  ApiService._internal() {
    _dio = Dio(
      BaseOptions(
        baseUrl: dotenv.env['API_BASE_URL'] ?? 'http://localhost:5000/api',
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 60),
        sendTimeout: const Duration(seconds: 60), 
        headers: {'Content-Type': 'application/json'},
      ),
    );

    _dio.interceptors.add(
      LogInterceptor(
        requestBody: true,
        responseBody: true,
        // The start-live response carries the RTMPS stream key — it must
        // never land in a log line, even on the pastor's own device.
        logPrint: (object) {
          final redacted = object
              .toString()
              .replaceAllMapped(
                RegExp(r'"rtmpStreamKey"\s*:\s*"[^"]*"'),
                (_) => '"rtmpStreamKey":"***"',
              )
              .replaceAll(
                RegExp(r'rtmps?://[^\s"<>]+'),
                'rtmp://***',
              );
          debugPrint(redacted);
        },
      ),
    );
  }

  static final ApiService instance = ApiService._internal();
  late final Dio _dio;

  Dio get client => _dio;
}