// lib/services/broadcast_stream_manager.dart

import 'dart:async';
import 'dart:io' show Platform;
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:permission_handler/permission_handler.dart';
import 'package:rtmp_streaming/rtmp_streaming.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

enum BroadcastPhase { initializing, live, reconnecting, error }

/// Owns the camera preview + RTMPS push for the pastor's broadcast.
/// The stream key only ever lives in memory, for this session only.
class BroadcastStreamManager extends ChangeNotifier {
  CameraController? _controller;
  BroadcastPhase phase = BroadcastPhase.initializing;
  String? statusMessage;
  String quality = '480p'; // '360p' | '480p'

  String _serverUrl = '';
  String _streamKey = '';
  bool _ending = false;
  int _restartAttempts = 0;
  Timer? _restartTimer;

  CameraController? get controller => _controller;
  bool get isStreaming => _controller?.value.isStreamingVideoRtmp ?? false;

  int get _videoBitrate => quality == '360p' ? 600 * 1024 : 1000 * 1024;
  ResolutionPreset get _preset =>
      quality == '360p' ? ResolutionPreset.low : ResolutionPreset.medium;
  int get _width => 640;
  int get _height => quality == '360p' ? 360 : 480;

  // Facebook convention: Server URL ends with '/', stream key is appended.
  // No key (local media server): use the server URL as-is, no trailing '/'.
  String get _fullUrl {
    final base = _serverUrl.trim();
    if (_streamKey.isEmpty) return base.replaceAll(RegExp(r'/+$'), '');
    return base.endsWith('/') ? '$base$_streamKey' : '$base/$_streamKey';
  }

  Future<void> start({
    required String serverUrl,
    required String streamKey,
  }) async {
    _serverUrl = serverUrl;
    _streamKey = streamKey;
    phase = BroadcastPhase.initializing;
    statusMessage = 'Starting camera…';
    notifyListeners();

    final cam = await Permission.camera.request();
    final mic = await Permission.microphone.request();
    if (!cam.isGranted || !mic.isGranted) {
      _fail('Camera and microphone permissions are required to go live.');
      return;
    }

    try {
      final cameras = await availableCameras();
      if (cameras.isEmpty) {
        _fail('No camera found on this phone.');
        return;
      }
      final controller = CameraController(_preset, enableAudio: true);
      await controller.initialize(cameras.first);
      await controller.setAudioSettings(128 * 1024);
      await controller.setVideoSettings(
          bitrate: _videoBitrate, width: _width, height: _height);
      await controller.setFrameRate(30);
      if (Platform.isAndroid) await controller.setForceBt709Color(true);
      _controller = controller;
      controller.addListener(_onControllerEvent);
      notifyListeners();

      await WakelockPlus.enable();
      await _push();
    } on CameraException catch (e) {
      _fail(_friendlyCameraError(e));
    } catch (e) {
      _fail(_sanitize('Could not start the camera: $e'));
    }
  }

  Future<void> _push() async {
    if (_ending || _controller == null) return;
    try {
      await _waitForPreviewReady();
      if (_ending || _controller == null) return;
      await _controller!
          .startVideoStreaming(
            _fullUrl,
            protocol: StreamingProtocol.rtmp,
            bitrate: _videoBitrate,
          )
          .timeout(const Duration(seconds: 12));
    } on TimeoutException {
      _fail(
          'The stream took too long to start. Check your connection, then End Live and try again.');
      return;
    } on CameraException catch (e) {
      _fail(_sanitize(
          'Could not start streaming: ${e.description ?? e.code}'));
      return;
    }
    if (!_ending) _goLive();
  }

  /// The native plugin drops `startVideoStreaming` without ever replying
  /// while the camera platform view is still being created — the Dart future
  /// hangs forever and no RTMP connection is attempted. `getHasAudio` errors
  /// with "no_camera" until that view exists, so poll it before streaming.
  Future<void> _waitForPreviewReady() async {
    for (var i = 0; i < 30 && !_ending && _controller != null; i++) {
      try {
        await _controller!.getHasAudio();
        return;
      } catch (_) {
        await Future<void>.delayed(const Duration(milliseconds: 200));
      }
    }
  }

  void _goLive() {
    phase = BroadcastPhase.live;
    statusMessage = null;
    _restartAttempts = 0;
    notifyListeners();
  }

  void _onControllerEvent() {
    final controller = _controller;
    if (controller == null || _ending) return;
    final type = controller.value.event?['eventType'] as String?;
    switch (type) {
      case 'success':
        _goLive();
      case 'rtmp_retry':
        // The native layer (RootEncoder/HaishinKit) is retrying on its own.
        if (phase != BroadcastPhase.reconnecting) {
          phase = BroadcastPhase.reconnecting;
          statusMessage = 'Connection lost — retrying…';
          notifyListeners();
        }
      case 'rtmp_stopped':
        _scheduleRestart('Connection dropped — reconnecting…');
      case 'error':
        final desc = controller.value.event?['errorDescription']?.toString() ??
            controller.value.errorDescription ??
            'Stream error';
        statusMessage = _sanitize(desc);
        if (phase == BroadcastPhase.live) phase = BroadcastPhase.reconnecting;
        notifyListeners();
    }
  }

  void _scheduleRestart(String message) {
    if (_ending || _restartTimer != null) return;
    if (_restartAttempts >= 5) {
      _fail('The connection keeps dropping. Check your internet, then End Live and try again.');
      return;
    }
    _restartAttempts++;
    phase = BroadcastPhase.reconnecting;
    statusMessage = '$message (attempt $_restartAttempts)';
    notifyListeners();
    _restartTimer = Timer(
      Duration(seconds: math.min(2 * _restartAttempts, 10)),
      () {
        _restartTimer = null;
        _attemptRestart();
      },
    );
  }

  Future<void> _attemptRestart() async {
    final controller = _controller;
    if (_ending || controller == null) return;
    try {
      if (controller.value.isStreamingVideoRtmp == true) {
        _goLive(); // recovered on its own
        return;
      }
      await controller.startVideoStreaming(
        _fullUrl,
        protocol: StreamingProtocol.rtmp,
        bitrate: _videoBitrate,
      );
      if (!_ending) _goLive();
    } catch (e) {
      _scheduleRestart(_sanitize('Reconnect failed: $e'));
    }
  }

  // Video settings only apply between streams, so a quality change stops
  // the stream, reconfigures bitrate/size, and pushes again.
  Future<void> setQuality(String q) async {
    if (q == quality) return;
    quality = q;
    notifyListeners();
    final controller = _controller;
    if (controller == null || _ending) return;
    try {
      if (controller.value.isStreamingVideoRtmp == true) {
        await controller.stopVideoStreaming();
      }
      await controller.setVideoSettings(
          bitrate: _videoBitrate, width: _width, height: _height);
      await controller.setFrameRate(30);
      if (!_ending) {
        await controller.startVideoStreaming(
          _fullUrl,
          protocol: StreamingProtocol.rtmp,
          bitrate: _videoBitrate,
        );
        if (!_ending) _goLive();
      }
    } catch (e) {
      _scheduleRestart(_sanitize('Could not switch quality: $e'));
    }
    notifyListeners();
  }

  Future<void> shutdown() async {
    _ending = true;
    _restartTimer?.cancel();
    _restartTimer = null;
    final controller = _controller;
    _controller = null;
    if (controller != null) {
      controller.removeListener(_onControllerEvent);
      try { await controller.stopVideoStreaming(); } catch (_) {}
      try { await controller.dispose(); } catch (_) {}
    }
    try { await WakelockPlus.disable(); } catch (_) {}
  }

  void _fail(String message) {
    phase = BroadcastPhase.error;
    statusMessage = message;
    notifyListeners();
  }

  String _friendlyCameraError(CameraException e) {
    final code = e.code.toLowerCase();
    final desc = (e.description ?? '').toLowerCase();
    if (code.contains('permission') ||
        code.contains('access') ||
        desc.contains('permission')) {
      return 'Camera and microphone permissions are required to go live.';
    }
    return _sanitize('Could not start the camera: ${e.description ?? e.code}');
  }

  // Native errors may embed the ingest URL (which contains the key) —
  // the key must never reach the UI, a log, or a crash report.
  String _sanitize(String text) {
    var out = text.replaceAll(RegExp(r'rtmps?://[^\s"<>]+'), 'rtmp://…');
    if (_streamKey.isNotEmpty) out = out.replaceAll(_streamKey, '••••');
    return out;
  }

  @override
  void dispose() {
    _ending = true;
    _restartTimer?.cancel();
    final controller = _controller;
    _controller = null;
    if (controller != null) {
      controller.removeListener(_onControllerEvent);
      // Fire-and-forget teardown; the screen awaits shutdown() first.
      Future(() async {
        try { await controller.stopVideoStreaming(); } catch (_) {}
        try { await controller.dispose(); } catch (_) {}
      });
    }
    WakelockPlus.disable().catchError((_) {});
    super.dispose();
  }
}
