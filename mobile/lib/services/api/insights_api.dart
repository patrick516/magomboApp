// lib/services/api/insights_api.dart

import '../api_service.dart';
import 'device_auth.dart';
import '../../models/monthly_insights.dart';

class InsightsApi {
  final _dio = ApiService.instance.client;

  /// Monthly report — month format "YYYY-MM".
  Future<MonthlyInsights> getMonthly(String month) async {
    final response = await _dio.get(
      '/analytics/monthly',
      queryParameters: {'month': month},
      options: await deviceOptions(),
    );
    return MonthlyInsights.fromJson(response.data['data'] as Map<String, dynamic>);
  }
}
