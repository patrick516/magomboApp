// lib/services/ota_service.dart
//
// Background self-update for the sideloaded APK.
//
// Channels (highest version wins):
//   1. Backend manifest  GET /api/app/version  (active after VPS deploy)
//   2. GitHub Releases   GET repos/<owner>/<repo>/releases/latest  (primary today)
//
// The APK is downloaded to app-external storage while the user keeps using
// the app; Android then requires a single tap on the system install sheet
// (security policy — no silent installs outside of managed devices).

import 'dart:io';

import 'package:android_intent_plus/android_intent.dart';
import 'package:android_intent_plus/flag.dart';
import 'package:dio/dio.dart';
import 'package:package_info_plus/package_info_plus.dart';
import 'package:path_provider/path_provider.dart';

import 'api_service.dart';

class OtaUpdate {
  final String version;
  final String? notes;
  final String apkUrl;
  final String source;

  const OtaUpdate({
    required this.version,
    required this.notes,
    required this.apkUrl,
    required this.source,
  });
}

class OtaService {
  static const _githubRepo = 'patrick516/magomboApp';

  /// Checks both channels and returns the highest version newer than the
  /// installed one, or null when the app is up to date.
  static Future<OtaUpdate?> checkForUpdate() async {
    final info = await PackageInfo.fromPlatform();
    final current = info.version; // e.g. "1.1.0" (buildNumber excluded)

    OtaUpdate? best;
    for (final candidate in await _candidates()) {
      if (!_isNewer(candidate.version, current)) continue;
      if (best == null || _isNewer(candidate.version, best.version)) {
        best = candidate;
      }
    }
    return best;
  }

  static Future<List<OtaUpdate>> _candidates() async {
    final updates = <OtaUpdate>[];

    // Channel 1 — self-hosted backend (silent no-op until deployed).
    try {
      final client = ApiService.instance.client; // baseUrl ends in /api
      final resp = await client.get('/app/version');
      final data = resp.data is Map ? (resp.data['data'] as Map?) : null;
      final version = data?['version'] as String?;
      if (version != null && version.isNotEmpty) {
        updates.add(OtaUpdate(
          version: version,
          notes: data?['notes'] as String?,
          apkUrl: '${client.options.baseUrl}/app/apk',
          source: 'backend',
        ));
      }
    } catch (_) {
      // Backend not deployed / offline — GitHub channel covers it.
    }

    // Channel 2 — GitHub Releases (works without VPS access).
    try {
      final dio = Dio(
        BaseOptions(
          baseUrl: 'https://api.github.com',
          connectTimeout: const Duration(seconds: 8),
          receiveTimeout: const Duration(seconds: 8),
          headers: {'Accept': 'application/vnd.github+json'},
        ),
      );
      final resp = await dio.get('/repos/$_githubRepo/releases/latest');
      final data = resp.data as Map<String, dynamic>;
      final tag = (data['tag_name'] as String? ?? '').replaceFirst(RegExp(r'^[vV]'), '');
      if (tag.isNotEmpty) {
        final assets = (data['assets'] as List?) ?? const [];
        for (final asset in assets) {
          final name = (asset['name'] as String? ?? '').toLowerCase();
          if (name.endsWith('.apk')) {
            updates.add(OtaUpdate(
              version: tag,
              notes: data['body'] as String?,
              apkUrl: asset['browser_download_url'] as String,
              source: 'github',
            ));
            break;
          }
        }
      }
    } catch (_) {
      // Rate-limited or offline — nothing to do.
    }

    return updates;
  }

  /// Downloads the APK in the background. Resolves with the local file.
  /// Reuses a previously finished download for the same version.
  static Future<File> download(OtaUpdate update, void Function(double progress) onProgress) async {
    final base = await getExternalStorageDirectory() ??
        await getApplicationDocumentsDirectory();
    final updatesDir = Directory('${base.path}/updates');
    if (!updatesDir.existsSync()) {
      updatesDir.createSync(recursive: true);
    }

    final file = File('${updatesDir.path}/Magombo-App-${update.version}.apk');
    if (file.existsSync() && await file.length() > 1024 * 1024) {
      onProgress(1);
      return file;
    }

    final dio = Dio(BaseOptions(
      connectTimeout: const Duration(seconds: 20),
      receiveTimeout: const Duration(minutes: 5),
    ));
    final tmpPath = '${file.path}.part';
    await dio.download(
      update.apkUrl,
      tmpPath,
      onReceiveProgress: (received, total) {
        if (total > 0) onProgress(received / total);
      },
    );
    final tmp = File(tmpPath);
    if (tmp.existsSync()) {
      if (file.existsSync()) file.deleteSync();
      await tmp.rename(file.path);
    }
    onProgress(1);
    return file;
  }

  /// Hands the APK to the system package installer. Android shows its own
  /// install confirmation sheet (one tap) — silent installs are not allowed
  /// for regular apps.
  static Future<void> install(File file) async {
    final info = await PackageInfo.fromPlatform();
    final relativePath = file.path.split('/').skipWhile((p) => p != 'updates').join('/');
    final uri = Uri.parse(
      'content://${info.packageName}.fileprovider/$relativePath',
    );
    final intent = AndroidIntent(
      action: 'android.intent.action.VIEW',
      data: uri.toString(),
      type: 'application/vnd.android.package-archive',
      flags: [
        Flag.FLAG_ACTIVITY_NEW_TASK,
        Flag.FLAG_GRANT_READ_URI_PERMISSION,
      ],
    );
    await intent.launch();
  }

  /// "1.2.0" > "1.1.0", "1.1.1" > "1.1.0", "1.1.0" == "1.1.0".
  static bool _isNewer(String candidate, String current) {
    final a = _parse(candidate);
    final b = _parse(current);
    for (var i = 0; i < 3; i++) {
      if (a[i] != b[i]) return a[i] > b[i];
    }
    return false;
  }

  static List<int> _parse(String version) {
    final parts = version.split('.');
    return List.generate(3, (i) => i < parts.length ? (int.tryParse(parts[i]) ?? 0) : 0);
  }
}