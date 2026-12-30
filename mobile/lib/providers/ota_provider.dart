// lib/providers/ota_provider.dart
//
// Drives the home-screen update banner: check once per app session, then
// download in the background until the APK is ready to install.

import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../services/ota_service.dart';

enum OtaStatus { idle, checking, downloading, ready, error }

class OtaState {
  final OtaStatus status;
  final OtaUpdate? update;
  final double progress;
  final File? file;

  const OtaState({
    required this.status,
    this.update,
    this.progress = 0,
    this.file,
  });
}

class OtaController extends Notifier<OtaState> {
  @override
  OtaState build() => const OtaState(status: OtaStatus.idle);

  bool _started = false;
  bool _dismissed = false;

  /// Safe to call from build — the actual work is async and runs once.
  void check() {
    if (_started || _dismissed) return;
    _started = true;
    _run();
  }

  Future<void> _run() async {
    state = const OtaState(status: OtaStatus.checking);
    try {
      final update = await OtaService.checkForUpdate();
      if (!ref.mounted) return;
      if (update == null) {
        state = const OtaState(status: OtaStatus.idle);
        return;
      }
      state = OtaState(status: OtaStatus.downloading, update: update);
      final file = await OtaService.download(update, (progress) {
        if (ref.mounted && !_dismissed) {
          state = OtaState(
            status: OtaStatus.downloading,
            update: update,
            progress: progress,
          );
        }
      });
      if (ref.mounted && !_dismissed) {
        state = OtaState(
          status: OtaStatus.ready,
          update: update,
          file: file,
          progress: 1,
        );
      }
    } catch (_) {
      if (ref.mounted) {
        state = const OtaState(status: OtaStatus.error);
      }
      _started = false; // allow a fresh check next time home opens
    }
  }

  void dismiss() {
    _dismissed = true;
    state = const OtaState(status: OtaStatus.idle);
  }
}

final otaProvider = NotifierProvider<OtaController, OtaState>(OtaController.new);