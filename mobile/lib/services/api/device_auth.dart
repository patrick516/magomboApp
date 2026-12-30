// Shared x-device-id options for routes behind requireDevice /
// requirePastorOrAdmin — the app's identity is its device id.
import 'package:dio/dio.dart';

import '../device_service.dart';

Future<Options> deviceOptions() async {
  final deviceId = await DeviceService.getDeviceId();
  return Options(headers: {'x-device-id': deviceId});
}
